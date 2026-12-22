import { S, L, can } from '../state.js';
import { html, raw, icon, money, nf, avatar, bookNo, fdate, fdatetime, on, $, toast, busy, emptyState, confirmBox, downloadCSV } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';
import { openCustomerForm, openPayment, openCharge } from '../forms.js';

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
  if (!c) { el.innerHTML = html`<div class="card">${emptyState('users', L('কাস্টমার পাওয়া যায়নি', 'Customer not found'))}</div>`.toString(); return; }
  ctx.title(c.name);
  const book = books.find((b) => b.id === c.book_id);
  const billCount = sales.filter((x) => x.status === 'active').length + entries.filter((e) => e.status === 'active' && !e.sale_id && e.kind !== 'payment').length;
  let run_ = 0;
  const ledger = entries.map((e) => { if (e.status === 'active') run_ += (e.kind === 'charge' ? 1 : e.kind === 'payment' ? -1 : 0) * Number(e.amount); return { ...e, bal: run_ }; });
  const portalUrl = () => new URL('portal.html', location.href).href.split('#')[0] + '?t=' + c.portal_token;
  const sh = S.shop;

  el.innerHTML = html`<div class="stack">
    <div class="page-head no-print"><div class="row"><a class="btn btn-ghost btn-icon" href="#/credit" aria-label="${L('পিছনে', 'Back')}">${icon('back')}</a>${avatar(c.name, c.photo_url, 'sm round')}<div><h1>${c.name}</h1>
      <div class="sub">${book ? bookNo(book.number) : ''}${c.occupation ? ' · ' + c.occupation : ''}${c.phone ? html` · <a href="tel:${c.phone}">${c.phone}</a>` : ''}${c.address ? ' · ' + c.address : ''}${c.foreman_name ? html` · ${L('ফোরম্যান: ', 'Foreman: ')}${c.foreman_name}${c.foreman_phone ? html` (<a href="tel:${c.foreman_phone}">${c.foreman_phone}</a>)` : ''}` : ''}</div></div></div>
      <div class="actions">${can('credit') ? html`<button class="btn btn-accent" id="chg">${icon('plus', 'i-sm')} ${L('বাকি যোগ', 'Add credit')}</button><button class="btn btn-primary" id="pay" ${c.balance <= 0 ? 'disabled' : ''}>${icon('wallet', 'i-sm')} ${L('টাকা জমা', 'Payment')}</button>` : ''}
        <button class="btn btn-outline" id="print">${icon('print', 'i-sm')} ${L('স্টেটমেন্ট PDF', 'Statement PDF')}</button>
        ${can('customerEdit') ? html`<button class="btn btn-outline btn-icon" id="edit" aria-label="${L('সম্পাদনা', 'Edit')}">${icon('edit')}</button><button class="btn btn-outline btn-icon" id="del" aria-label="${L('কাস্টমার মুছুন', 'Delete customer')}" title="${L('কাস্টমার মুছুন', 'Delete customer')}">${icon('trash')}</button>` : ''}</div></div>

    <div class="stats no-print">
      <div class="card stat"><div class="label">${L('বর্তমান বাকি', 'Current due')}</div><div class="value ${c.balance > 0 ? 'due' : 'clear'}">${money(c.balance)}</div></div>
      <div class="card stat"><div class="label">${L('মোট কেনাকাটা', 'Total purchases')}</div><div class="value">${money(c.total_purchase)}</div></div>
      <div class="card stat"><div class="label">${L('মোট পরিশোধ', 'Total paid')}</div><div class="value">${money(c.total_paid)}</div></div>
      <div class="card stat"><div class="label">${L('মোট বিল', 'Bills')}</div><div class="value">${nf(billCount, 0)}</div><div class="hint">${L('বিল + দৈনিক এন্ট্রি', 'bills + daily entries')}</div></div></div>

    ${can('customerEdit') ? html`<div class="card no-print"><div class="card-head"><h2>${icon('link', 'i-sm')} ${L('কাস্টমারের ব্যক্তিগত লিংক', 'Customer’s private link')}</h2></div>
      <p class="muted sm" style="margin-bottom:10px">${L('এই লিংকে কাস্টমার শুধু নিজের বাকি, বিল ও জমার ইতিহাস দেখতে পারবেন। কিছু বদলাতে পারবেন না।', 'With this link the customer can only view their own due, bills and payments. They cannot change anything.')}</p>
      <div class="row wrap"><input class="input grow" readonly id="plink" value="${portalUrl()}" style="min-width:200px"><button class="btn btn-outline" id="pcopy">${icon('copy', 'i-sm')} ${L('কপি', 'Copy')}</button>
        <a class="btn btn-outline" id="pwa" target="_blank" rel="noopener" href="https://wa.me/${(c.phone || '').replace(/\D/g, '').replace(/^0/, '880')}?text=${encodeURIComponent(L(`${sh.name}: আপনার বাকির হিসাব এই লিংকে দেখুন — `, `${sh.name}: view your account here — `) + portalUrl())}">${icon('share', 'i-sm')} WhatsApp</a>
        <button class="btn btn-ghost btn-sm" id="pregen">${L('নতুন লিংক', 'New link')}</button></div></div>` : ''}

    <div class="card pad0 print-area"><div class="print-only" style="padding:0 0 10px"><h2>${sh.name}</h2><div>${[sh.address, sh.phone].filter(Boolean).join(' · ')}</div>
      <p style="margin-top:8px"><b>${L('বাকি খাতার স্টেটমেন্ট', 'Credit statement')}</b> — ${c.name} ${book ? '· ' + bookNo(book.number) : ''}${c.phone ? ' · ' + c.phone : ''}<br>${L('তারিখ: ', 'Date: ')}${fdate(new Date().toISOString())} · ${L('বর্তমান বাকি: ', 'Current due: ')}<b>${money(c.balance)}</b></p></div>
      <div class="card-head" style="padding:16px 16px 0"><h2>${L('লেনদেনের ইতিহাস', 'Transaction history')}</h2><button class="btn btn-ghost btn-sm no-print" id="csv">${icon('download', 'i-sm')} CSV</button></div>
      ${ledger.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('তারিখ', 'Date')}</th><th>${L('বিবরণ', 'Details')}</th><th class="r">${L('বাকি', 'Charge')}</th><th class="r">${L('জমা', 'Paid')}</th><th class="r">${L('ব্যালেন্স', 'Balance')}</th><th class="no-print"></th></tr></thead><tbody>
        ${[...ledger].reverse().map((e) => html`<tr class="${e.status === 'void' ? 'void' : ''}"><td data-l="" class="sm nowrap">${fdate(e.entry_date)}</td>
          <td data-l="">${e.sales ? html`<a href="#/bills/${e.sale_id}" class="bold">${e.sales.invoice_no}</a>` : e.kind === 'charge' ? L('বাকি', 'Credit') : e.kind === 'cash' ? html`<span class="badge ok">${L('নগদ', 'Cash')}</span> ${money(e.amount)}` : e.kind === 'online_qr' ? html`<span class="badge">${L('অনলাইন / QR', 'Online / QR')}</span> ${money(e.amount)}` : L('জমা', 'Payment')}${e.note && !e.sales ? html` <span class="muted sm">· ${e.note}</span>` : ''}${e.status === 'void' ? html` <span class="badge bad">${L('বাতিল', 'Void')}</span><span class="muted xs"> ${e.void_reason || ''}</span>` : ''}</td>
          <td class="r num ${e.kind === 'charge' ? 'due' : ''}" data-l="${L('বাকি', 'Charge')}">${e.kind === 'charge' ? money(e.amount) : ''}</td>
          <td class="r num ${e.kind === 'payment' ? 'clear' : ''}" data-l="${L('জমা', 'Paid')}">${e.kind === 'payment' ? money(e.amount) : ''}</td>
          <td class="r num ledger-bal" data-l="${L('ব্যালেন্স', 'Bal')}">${e.status === 'active' ? money(e.bal) : ''}</td>
          <td class="r no-print">${e.status === 'active' && !e.sale_id && can('credit') ? html`<button class="btn btn-ghost btn-sm" data-void="${e.id}">${can('void') ? L('বাতিল', 'Cancel') : L('ফেরত', 'Undo')}</button>` : ''}</td></tr>`)}</tbody></table></div>` : emptyState('book', L('এখনো কোনো লেনদেন নেই', 'No transactions yet'))}</div>

    ${sales.length ? html`<div class="card pad0 no-print"><div class="card-head" style="padding:16px 16px 0"><h2>${L('বিলসমূহ', 'Bills')}</h2></div><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('বিল নং', 'Invoice')}</th><th>${L('তারিখ', 'Date')}</th><th class="r">${L('মোট', 'Total')}</th><th class="r">${L('বাকি', 'Due')}</th></tr></thead><tbody>
      ${sales.map((s) => html`<tr class="tap ${s.status === 'void' ? 'void' : ''}" data-bill="${s.id}"><td class="bold" data-l="">${s.invoice_no}</td><td class="sm" data-l="">${fdate(s.sale_date)}</td><td class="r num" data-l="${L('মোট', 'Total')}">${money(s.total)}</td><td class="r num ${s.due > 0 ? 'due' : 'muted'}" data-l="${L('বাকি', 'Due')}">${money(s.due)}</td></tr>`)}</tbody></table></div></div>` : ''}</div>`.toString();

  const reload = () => ctx.rerender();
  const q = (s) => $(s, el);
  if (q('#chg')) q('#chg').onclick = () => openCharge({ customer: c, onDone: reload });
  if (q('#pay')) q('#pay').onclick = () => openPayment({ customer: c, onDone: reload });
  q('#print').onclick = () => window.print();
  if (q('#del')) q('#del').onclick = async () => {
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
  q('#csv').onclick = () => downloadCSV(`statement-${c.name}.csv`, [['date', 'details', 'charge', 'payment', 'balance', 'status'], ...ledger.map((e) => [e.entry_date, e.sales ? e.sales.invoice_no : e.note || e.kind, e.kind === 'charge' ? e.amount : '', e.kind === 'payment' ? e.amount : '', e.status === 'active' ? e.bal : '', e.status])]);
  on(el, 'click', '[data-bill]', (e, tr) => ctx.go('bills/' + tr.dataset.bill));
  on(el, 'click', '[data-void]', async (e, b) => {
    const entry = entries.find((x) => x.id === b.dataset.void);
    const mine = entry.created_by === S.user.id && Date.now() - new Date(entry.created_at).getTime() < 600000;
    const r = await confirmBox({ title: L('এই এন্ট্রি বাতিল করবেন?', 'Cancel this entry?'), message: `${entry.kind === 'charge' ? L('বাকি', 'Credit') : entry.kind === 'cash' ? L('নগদ', 'Cash') : entry.kind === 'online_qr' ? L('অনলাইন', 'Online') : L('জমা', 'Payment')} ${money(entry.amount)} — ${L('কাস্টমারের বাকি আবার ঠিক হয়ে যাবে। অডিট রেকর্ডে থাকবে।', 'The customer’s due is corrected. This is kept in the audit history.')}`, danger: true, reason: can('void') && !mine, confirmText: L('বাতিল করুন', 'Cancel entry') });
    if (!r.ok) return;
    try { await rpc('void_credit_entry', { p_shop: S.shop.id, p_entry: entry.id, p_reason: r.reason || null }); toast(L('এন্ট্রি বাতিল হয়েছে', 'Entry cancelled'), { type: 'ok' }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
  if (q('#pcopy')) {
    q('#pcopy').onclick = async () => { try { await navigator.clipboard.writeText(portalUrl()); toast(L('লিংক কপি হয়েছে', 'Link copied'), { type: 'ok' }); } catch (e) { q('#plink').select(); } };
    q('#pregen').onclick = async () => {
      const r = await confirmBox({ title: L('নতুন লিংক বানাবেন?', 'Create a new link?'), message: L('আগের লিংকটি আর কাজ করবে না। কাস্টমারকে নতুন লিংক দিতে হবে।', 'The old link will stop working. You must give the customer the new one.'), danger: true });
      if (!r.ok) return;
      try { await rpc('regenerate_portal_token', { p_shop: S.shop.id, p_customer: c.id }); reload(); } catch (e) { toast(e.message, { type: 'err' }); }
    };
  }
}
