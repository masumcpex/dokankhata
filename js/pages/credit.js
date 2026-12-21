import { S, L, can } from '../state.js';
import { html, raw, icon, money, nf, avatar, bookNo, on, $, $$, debounce, toast, busy, emptyState, openModal, toNum, r2, downloadCSV } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';
import { openCustomerForm, pickCustomer, openPayment } from '../forms.js';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('বাকি খাতা', 'Credit Book'));
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  let books = [], customers = [];
  const st = { book: 'all', q: '', mode: qs.get('quick') === '1' ? 'quick' : 'list', onlyDue: false, limit: 60 };
  const load = async () => {
    [books, customers] = await Promise.all([
      run(S.sb.from('credit_books').select('id,number,title').eq('shop_id', S.shop.id).order('number')),
      fetchAll(() => S.sb.from('customers').select('id,name,phone,photo_url,occupation,foreman_name,book_id,balance,total_purchase,total_paid,active').eq('shop_id', S.shop.id).eq('active', true).order('name')),
    ]);
  };
  await load(); if (!ctx.alive()) return;

  el.innerHTML = html`<div class="stack">
    <div class="page-head"><div><h1>${L('বাকি খাতা', 'Credit Book')}</h1><div class="sub">${L('বুক নম্বর বা নাম লিখে খুঁজুন', 'Search by book number or name')}</div></div>
      <div class="actions"><button class="btn btn-outline btn-sm" id="exp">${icon('download', 'i-sm')} CSV</button>
        ${can('customerNew') ? html`<button class="btn btn-primary" id="nbook">${icon('plus', 'i-sm')} ${L('নতুন বুক', 'New book')}</button>` : ''}</div></div>
    <div class="stats" id="sum"></div>
    <div class="card stack" style="gap:12px"><div class="row wrap between"><div class="search grow" style="min-width:200px">${icon('search')}<input class="input" id="q" placeholder="${L('বুক নম্বর বা নাম লিখুন (যেমন 12)', 'Book number or name (e.g. 12)')}" inputmode="search" enterkeyhint="search" autocomplete="off"></div>
      <div class="seg" id="mode"><button data-m="list">${L('তালিকা', 'List')}</button>${can('credit') ? html`<button data-m="quick">${L('দৈনিক এন্ট্রি', 'Daily entry')}</button>` : ''}</div></div>
      <label class="check sm"><input type="checkbox" id="due"> ${L('শুধু যাদের বাকি আছে', 'Only customers with dues')}</label></div>
    <div class="card pad0" id="body"></div></div>`.toString();

  const bookOf = (id) => books.find((b) => b.id === id);
  const sumOf = (list) => list.reduce((a, c) => a + Number(c.balance), 0);
  const numOf = (c) => (bookOf(c.book_id) ? bookOf(c.book_id).number : 1e9);
  const filtered = () => {
    const s = st.q.trim().toLowerCase();
    const isNum = /^\d+$/.test(s);
    const list = customers.filter((c) => (!st.onlyDue || c.balance > 0) && (!s || c.name.toLowerCase().includes(s) || (c.phone || '').includes(s) || (c.foreman_name || '').toLowerCase().includes(s) || (isNum && String(numOf(c)) === String(Number(s)))));
    return list.sort((x, y) => (isNum && (numOf(x) === Number(s)) !== (numOf(y) === Number(s)) ? (numOf(x) === Number(s) ? -1 : 1) : numOf(x) - numOf(y) || x.name.localeCompare(y.name)));
  };
  const drawBooks = () => {};
  const drawSum = () => {
    const list = customers;
    $('#sum', el).innerHTML = html`<div class="card stat"><div class="label"><span class="ic bad">${icon('book', 'i-sm')}</span>${L('মোট বাকি', 'Total due')}</div><div class="value">${money(sumOf(list))}</div></div>
      <div class="card stat"><div class="label"><span class="ic">${icon('users', 'i-sm')}</span>${L('কাস্টমার', 'Customers')}</div><div class="value">${nf(list.length, 0)}</div><div class="hint">${L(`${nf(list.filter((c) => c.balance > 0).length, 0)} জনের বাকি আছে`, `${nf(list.filter((c) => c.balance > 0).length, 0)} with dues`)}</div></div>`.toString();
  };
  const row = (c) => html`<a class="list-item" href="#/customer/${c.id}" style="padding:12px 16px;margin:0;border-radius:0"><span class="bk-badge">${bookOf(c.book_id) ? nf(bookOf(c.book_id).number, 0) : '–'}</span>${avatar(c.name, c.photo_url, 'sm round')}
    <div class="grow"><b class="truncate" style="display:block">${c.name}</b><span class="muted xs">${c.phone || ''}${c.foreman_name ? ' · ' + L('ফোরম্যান: ', 'Foreman: ') + c.foreman_name : ''}</span></div>
    <div class="right">${c.balance > 0 ? html`<div class="due">${money(c.balance)}</div>` : c.balance < 0 ? html`<div class="clear">${L('অগ্রিম ', 'Advance ')}${money(-c.balance)}</div>` : html`<div class="muted sm">${L('বাকি নেই', 'Clear')}</div>`}</div></a>`;
  const quickRow = (c) => html`<div class="quick-row" data-cid="${c.id}" style="padding:10px 16px"><div class="row" style="min-width:0"><span class="bk-badge">${bookOf(c.book_id) ? nf(bookOf(c.book_id).number, 0) : '–'}</span>${avatar(c.name, c.photo_url, 'xs')}<div class="grow"><b class="truncate" style="display:block">${c.name}</b><span class="xs ${c.balance > 0 ? 'due' : 'muted'}" data-bal>${L('বাকি ', 'Due ')}${money(c.balance)}</span></div></div>
    <div class="quick-btns">${[2, 5, 10, 20].map((v) => html`<button class="btn btn-outline btn-sm" data-add="${v}">+${nf(v, 0)}</button>`)}<input class="input" inputmode="decimal" placeholder="${L('RM', 'RM')}" data-custom aria-label="${L('অন্য পরিমাণ', 'Custom amount')}"><button class="btn btn-accent btn-sm" data-addc>${L('যোগ', 'Add')}</button>${c.balance > 0 ? html`<button class="btn btn-primary btn-sm" data-pay>${L('জমা', 'Pay')}</button>` : ''}</div></div>`;
  const drawBody = () => {
    const list = filtered();
    $$('#mode button', el).forEach((b) => b.classList.toggle('on', b.dataset.m === st.mode));
    const bk = st.book !== 'all' ? bookOf(st.book) : null;
    if (!customers.length) { $('#body', el).innerHTML = emptyState('users', L('এখনো কোনো কাস্টমার নেই', 'No customers yet'), L('"নতুন বুক" চেপে যোগ করুন', 'Tap “New book” to add one')).toString(); return; }
    if (!list.length) { $('#body', el).innerHTML = emptyState('search', L('কাউকে পাওয়া যায়নি', 'Nobody found')).toString(); return; }
    $('#body', el).innerHTML = (st.mode === 'quick'
      ? html`<div class="muted sm" style="padding:12px 16px 0">${L('নামের পাশের বাটনে ট্যাপ করলেই বাকি যোগ হবে। ভুল হলে ১০ মিনিটের মধ্যে "ফেরত" চাপুন।', 'Tap a button to add credit instantly. Made a mistake? Press “Undo” within 10 minutes.')}</div><div style="padding:0 0 6px">${list.slice(0, 200).map(quickRow)}</div>`
      : html`<div class="list">${list.slice(0, st.limit).map(row)}</div>${list.length > st.limit ? html`<div style="padding:12px;text-align:center"><button class="btn btn-outline btn-sm" id="more">${L(`আরও দেখান (${nf(list.length - st.limit, 0)}টি বাকি)`, `Show more (${nf(list.length - st.limit, 0)} left)`)}</button></div>` : ''}`).toString();
  };
  const redraw = () => { drawBooks(); drawSum(); drawBody(); };
  redraw();

  const reload = async () => { await load(); redraw(); };
  $('#q', el).addEventListener('input', debounce((e) => { st.q = e.target.value; st.limit = 60; drawBody(); }, 120));
  $('#due', el).onchange = (e) => { st.onlyDue = e.target.checked; drawBody(); };
  on(el, 'click', '#more', () => { st.limit += 60; drawBody(); });
  on(el, 'click', '#mode button', (e, b) => { st.mode = b.dataset.m; drawBody(); });

  // quick daily entry
  const quickAdd = async (btn, cid, amount) => {
    const c = customers.find((x) => x.id === cid); if (!c || amount <= 0) return;
    await busy(btn, async () => {
      try {
        const id = await rpc('add_credit_charge', { p_shop: S.shop.id, p_customer: cid, p_amount: amount, p_note: null, p_date: null });
        c.balance = r2(Number(c.balance) + amount); c.total_purchase = r2(Number(c.total_purchase) + amount);
        const row = $(`[data-cid="${cid}"]`, el);
        if (row) { const b = $('[data-bal]', row); b.textContent = L('বাকি ', 'Due ') + money(c.balance); b.className = 'xs due'; const inp = $('[data-custom]', row); if (inp) inp.value = ''; }
        drawBooks(); drawSum();
        toast(`${c.name}: +${money(amount)}`, { type: 'ok', action: { label: L('ফেরত', 'Undo'), fn: async () => {
          try { await rpc('void_credit_entry', { p_shop: S.shop.id, p_entry: id, p_reason: null }); toast(L('ফেরত নেওয়া হয়েছে', 'Undone')); await reload(); } catch (e) { toast(e.message, { type: 'err' }); }
        } } });
      } catch (e) { toast(e.message, { type: 'err' }); }
    });
  };
  on(el, 'click', '[data-add]', (e, b) => quickAdd(b, b.closest('[data-cid]').dataset.cid, +b.dataset.add));
  on(el, 'click', '[data-addc]', (e, b) => { const row = b.closest('[data-cid]'); quickAdd(b, row.dataset.cid, r2(toNum($('[data-custom]', row).value))); });
  on(el, 'keydown', '[data-custom]', (e, inp) => { if (e.key === 'Enter') { const row = inp.closest('[data-cid]'); quickAdd($('[data-addc]', row), row.dataset.cid, r2(toNum(inp.value))); } });
  on(el, 'click', '[data-pay]', (e, b) => { const c = customers.find((x) => x.id === b.closest('[data-cid]').dataset.cid); openPayment({ customer: c, onDone: reload }); });

  const nb = $('#nbook', el);
  if (nb) nb.onclick = () => openCustomerForm({ onSaved: reload });
  $('#exp', el).onclick = () => {
    const bk = Object.fromEntries(books.map((b) => [b.id, b.number]));
    downloadCSV('credit-book.csv', [['book', 'name', 'phone', 'foreman', 'total_purchase', 'total_paid', 'due'], ...customers.map((c) => [bk[c.book_id] || '', c.name, c.phone || '', c.foreman_name || '', c.total_purchase, c.total_paid, c.balance])]);
  };
  if (qs.get('pay') === '1') {
    const c = await pickCustomer({ customers: customers.filter((x) => x.balance > 0), books });
    if (c) openPayment({ customer: c, onDone: reload });
  }
}
