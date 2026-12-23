import { S, L, can } from '../state.js';
import { html, raw, icon, money, nf, avatar, bkTag, on, $, $$, debounce, toast, busy, emptyState, openModal, toNum, r2, downloadCSV } from '../ui.js';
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
      fetchAll(() => S.sb.from('customers').select('id,name,phone,photo_url,occupation,foreman_name,book_id,book_no,balance,total_purchase,total_paid,active').eq('shop_id', S.shop.id).eq('active', true).order('name')),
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
  const sumOf = (list) => list.reduce((a, c) => a + Number(c.balance || 0), 0);
  const bookNumOf = (c) => bookOf(c.book_id)?.number ?? c.book_no ?? null;
  const numOf = (c) => { const n = bookNumOf(c); return n != null ? Number(n) : 1e9; };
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
  const row = (c) => { const bkNum = bookNumOf(c); return html`<a class="list-item" href="#/customer/${c.id}" style="padding:12px 16px;margin:0;border-radius:0"><span class="bk-badge">${bkNum != null ? bkTag(bkNum) : '–'}</span>${avatar(c.name, c.photo_url, 'sm round')}
    <div class="grow"><b class="truncate" style="display:block">${c.name}</b><span class="muted xs">${c.phone || ''}${c.foreman_name ? ' · ' + L('ফোরম্যান: ', 'Foreman: ') + c.foreman_name : ''}</span></div>
    <div class="right">${c.balance > 0 ? html`<div class="due">${money(c.balance)}</div>` : c.balance < 0 ? html`<div class="clear">${L('অগ্রিম ', 'Advance ')}${money(-c.balance)}</div>` : html`<div class="muted sm">${L('বাকি নেই', 'Clear')}</div>`}</div></a>`; };
  const quickRow = (c) => { const bkNum = bookNumOf(c); return html`<div class="quick-row" data-cid="${c.id}" style="padding:10px 16px"><div class="row qr-card" style="min-width:0" role="button" tabindex="0" aria-label="${L('হিসাব এন্ট্রি', 'Open entry keypad')}"><span class="bk-badge">${bkNum != null ? bkTag(bkNum) : '–'}</span><a class="qr-av" href="#/customer/${c.id}" aria-label="${L('প্রোফাইল', 'Profile')}">${avatar(c.name, c.photo_url, 'xs')}</a><div class="grow"><a class="qr-name truncate" href="#/customer/${c.id}" style="display:block;font-weight:700;color:inherit">${c.name}</a><span class="xs ${c.balance > 0 ? 'due' : 'muted'}" data-bal>${L('বাকি ', 'Due ')}${money(c.balance)}</span></div></div>
    <div class="quick-btns">${[2, 5, 10, 20].map((v) => html`<button class="btn btn-outline btn-sm" data-add="${v}">+${nf(v, 0)}</button>`)}<input class="input" readonly inputmode="none" placeholder="${L('RM', 'RM')}" data-custom aria-label="${L('অন্য পরিমাণ', 'Custom amount')}">${c.balance > 0 ? html`<button class="btn btn-primary btn-sm" data-pay>${L('জমা', 'Pay')}</button>` : ''}</div></div>`; };
  const drawBody = () => {
    const list = filtered();
    $$('#mode button', el).forEach((b) => b.classList.toggle('on', b.dataset.m === st.mode));
    if (!customers.length) { $('#body', el).innerHTML = emptyState('users', L('এখনো কোনো কাস্টমার নেই', 'No customers yet'), L('"নতুন বুক" চেপে যোগ করুন', 'Tap “New book” to add one')).toString(); return; }
    if (!list.length) { $('#body', el).innerHTML = emptyState('search', L('কাউকে পাওয়া যায়নি', 'Nobody found')).toString(); return; }
    $('#body', el).innerHTML = (st.mode === 'quick'
      ? html`<div class="muted sm" style="padding:12px 16px 0">${L('+ বাটনে বাকি যোগ হবে। কার্ড বা RM ঘরে চাপলে ক্যালকুলেটর খুলবে (বাকি / নগদ / অনলাইন)। ভুল হলে "ফেরত" চাপুন।', 'The + buttons add credit. Tap the card or RM box for the keypad (credit / cash / online). Press “Undo” if wrong.')}</div><div style="padding:0 0 6px">${list.slice(0, 200).map(quickRow)}</div>`
      : html`<div class="list">${list.slice(0, st.limit).map(row)}</div>${list.length > st.limit ? html`<div style="padding:12px;text-align:center"><button class="btn btn-outline btn-sm" id="more">${L(`আরও দেখান (${nf(list.length - st.limit, 0)}টি বাকি)`, `Show more (${nf(list.length - st.limit, 0)} left)`)}</button></div>` : ''}`).toString();
  };
  const redraw = () => { drawBooks(); drawSum(); drawBody(); };
  redraw();

  const reload = async () => { await load(); redraw(); };
  $('#q', el).addEventListener('input', debounce((e) => { st.q = e.target.value; st.limit = 60; drawBody(); }, 120));
  $('#due', el).onchange = (e) => { st.onlyDue = e.target.checked; drawBody(); };
  on(el, 'click', '#more', () => { st.limit += 60; drawBody(); });
  on(el, 'click', '#mode button', (e, b) => { st.mode = b.dataset.m; drawBody(); });

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const pickId = (res) => {
    if (!res) return '';
    if (typeof res === 'string') {
      try { const p = JSON.parse(res); return p?.id || p?.entry_id || res; } catch { return res; }
    }
    return res.id || res.entry_id || res.data?.id || '';
  };
  const pending = new Set();
  const refreshRow = (c) => {
    drawSum();
    const row = $(`[data-cid="${c.id}"]`, el);
    if (row) { const b = $('[data-bal]', row); if (b) { b.textContent = L('বাকি ', 'Due ') + money(c.balance); b.className = 'xs ' + (c.balance > 0 ? 'due' : 'muted'); } }
  };
  const undoToast = (c, entryId, label) => {
    if (!UUID.test(String(entryId || ''))) return toast(L('এন্ট্রি আইডি পাওয়া যায়নি', 'Entry id missing'), { type: 'err' });
    toast(`${c.name}: ${label}`, { type: 'ok', key: 'undo', action: { label: L('ফেরত', 'Undo'), fn: async () => {
      try { await rpc('void_credit_entry', { p_shop: S.shop.id, p_entry: String(entryId), p_reason: null }); toast(L('ফেরত নেওয়া হয়েছে', 'Undone'), { key: 'undo' }); await reload(); } catch (e) { toast(e.message, { type: 'err' }); }
    } } });
  };
  const apply = (c, method, amount) => {
    if (method === 'credit') { c.balance = r2(Number(c.balance || 0) + amount); c.total_purchase = r2(Number(c.total_purchase || 0) + amount); }
    else if (method === 'pay') { c.balance = r2(Number(c.balance || 0) - amount); c.total_paid = r2(Number(c.total_paid || 0) + amount); }
    else { c.total_purchase = r2(Number(c.total_purchase || 0) + amount); c.total_paid = r2(Number(c.total_paid || 0) + amount); }
  };
  const submit = async (c, method, amount, btn) => {
    amount = r2(amount);
    if (!c || !(amount > 0)) { toast(L('টাকার পরিমাণ ০ এর বেশি দিন', 'Enter an amount above 0'), { type: 'err' }); return false; }
    if (pending.has(c.id)) return false;
    if (method === 'pay' && amount > Number(c.balance || 0) + 0.001) { toast(L('বাকির চেয়ে বেশি জমা নেওয়া যায় না', 'Payment is more than the due'), { type: 'err' }); return false; }
    pending.add(c.id); if (btn) btn.disabled = true;
    try {
      const rawId = method === 'pay'
        ? await rpc('add_credit_payment', { p_shop: S.shop.id, p_customer: c.id, p_amount: amount, p_note: null, p_date: null })
        : method === 'credit'
          ? await rpc('add_credit_charge', { p_shop: S.shop.id, p_customer: c.id, p_amount: amount, p_note: null, p_date: null })
          : await rpc('add_quick_entry', { p_shop: S.shop.id, p_customer: c.id, p_amount: amount, p_method: method, p_note: null, p_date: null });
      const id = pickId(rawId);
      apply(c, method, amount); refreshRow(c);
      undoToast(c, id, (method === 'pay' ? L('জমা ', 'Paid ') : method === 'cash' ? L('নগদ ', 'Cash ') : method === 'online' ? L('অনলাইন ', 'Online ') : '+') + money(amount));
      load().then(() => drawSum()).catch(() => {});
      return true;
    } catch (e) { toast(e.message, { type: 'err' }); return false; }
    finally { pending.delete(c.id); if (btn) btn.disabled = false; }
  };

  const METHODS = [['credit', L('বাকি', 'Credit')], ['cash', L('নগদ', 'Cash')], ['online', L('অনলাইন / QR', 'Online / QR')]];
  const evalExpr = (ex) => {
    const t = ex.match(/\d*\.?\d+|\d+\.|[+-]/g) || []; let tot = 0, sign = 1, any = false;
    for (const x of t) { if (x === '+') sign = 1; else if (x === '-') sign = -1; else { tot += sign * parseFloat(x); sign = 1; any = true; } }
    return any && Number.isFinite(tot) ? r2(tot) : 0;
  };
  const openCalc = (c, first = 'credit') => {
    let method = first, ex = '';
    const keys = ['7', '8', '9', 'bs', '4', '5', '6', '+', '1', '2', '3', '-', 'C', '0', '.', '='];
    const bkNum = bookNumOf(c);
    const m = openModal({ title: L('এন্ট্রি', 'Entry'),
      body: html`<div class="calc"><div class="row calc-who">${avatar(c.name, c.photo_url, 'sm round')}<div class="grow"><b class="truncate" style="display:block">${c.name}</b><span class="muted xs">${bkNum != null ? bkTag(bkNum) : ''} · ${L('বাকি ', 'Due ')}<span id="cdue">${money(c.balance)}</span></span></div></div>
        <div class="calc-m">${METHODS.map(([k, v]) => html`<button type="button" class="m-${k}" data-m="${k}">${v}</button>`)}</div>
        ${c.balance > 0 ? html`<button type="button" class="calc-pay" data-m="pay">${icon('wallet', 'i-sm')} ${L('টাকা জমা (পুরোনো বাকি শোধ)', 'Payment (settle old dues)')}</button>` : ''}
        <div class="calc-screen"><div class="calc-ex" id="cex">0</div><div class="calc-val" id="cval">${money(0)}</div></div>
        <div class="calc-keys">${keys.map((k) => html`<button type="button" data-k="${k}">${k === 'bs' ? '⌫' : k === '-' ? '−' : k}</button>`)}</div></div>`,
      footer: html`<button class="btn btn-ghost" data-close>${L('বন্ধ', 'Close')}</button><button class="btn calc-save m-credit" id="csave">${L('সংরক্ষণ', 'Save')}</button>` });
    const box = m.el, cex = $('#cex', box), cval = $('#cval', box), save = $('#csave', box), cdue = $('#cdue', box);
    const label = () => ({ credit: L('বাকি যোগ করুন', 'Add credit'), cash: L('নগদ সংরক্ষণ', 'Save cash'), online: L('অনলাইন সংরক্ষণ', 'Save online'), pay: L('জমা নিন', 'Take payment') })[method];
    const draw = () => {
      const v = evalExpr(ex);
      cex.textContent = ex ? ex.replace(/-/g, '−') : '0'; cval.textContent = money(v);
      if (cdue) cdue.textContent = money(c.balance);
      save.className = 'btn calc-save m-' + method; save.textContent = label() + (v > 0 ? ' · ' + money(v) : ''); save.disabled = !(v > 0) || pending.has(c.id);
      box.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === method));
    };
    box.addEventListener('click', (e) => {
      const mb = e.target.closest('[data-m]'); if (mb) { method = mb.dataset.m; draw(); return; }
      const kb = e.target.closest('[data-k]'); if (!kb) return;
      const k = kb.dataset.k;
      if (k === 'C') ex = '';
      else if (k === 'bs') ex = ex.slice(0, -1);
      else if (k === '=') { const v = evalExpr(ex); ex = v ? String(v) : ''; }
      else if (k === '+' || k === '-') { if (ex && !/[+-]$/.test(ex)) ex += k; else if (!ex && k === '-') ex = ''; }
      else if (k === '.') { const last = ex.split(/[+-]/).pop(); if (!last.includes('.')) ex += last === '' ? '0.' : '.'; }
      else { const last = ex.split(/[+-]/).pop(); if (last === '0') ex = ex.slice(0, -1) + k; else if (ex.length < 14 && !/\.\d{2}$/.test(last)) ex += k; }
      draw();
    });
    save.onclick = async () => { const ok = await submit(c, method, evalExpr(ex), save); if (ok) m.close(); else draw(); };
    draw();
  };
  const cust = (el2) => customers.find((x) => x.id === el2.closest('[data-cid]').dataset.cid);
  on(el, 'click', '[data-add]', (e, b) => submit(cust(b), 'credit', +b.dataset.add, b));
  on(el, 'click', '[data-custom]', (e, b) => openCalc(cust(b)));
  on(el, 'click', '[data-pay]', (e, b) => { const c = cust(b); if (c) openCalc(c, 'pay'); });
  on(el, 'click', '.qr-card', (e, b) => { if (e.target.closest('a')) return; const c = cust(b); if (c) openCalc(c); });
  on(el, 'keydown', '.qr-card', (e, b) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const c = cust(b); if (c) openCalc(c); } });

  const nb = $('#nbook', el);
  if (nb) nb.onclick = () => openCustomerForm({ onSaved: reload });
  $('#exp', el).onclick = () => {
    const bk = Object.fromEntries(books.map((b) => [b.id, b.number]));
    downloadCSV('credit-book.csv', [['book', 'name', 'phone', 'foreman', 'total_purchase', 'total_paid', 'due'], ...customers.map((c) => [bk[c.book_id] ?? c.book_no ?? '', c.name, c.phone || '', c.foreman_name || '', c.total_purchase, c.total_paid, c.balance])]);
  };
  if (qs.get('pay') === '1') {
    const c = await pickCustomer({ customers: customers.filter((x) => x.balance > 0), books });
    if (c) openPayment({ customer: c, onDone: reload });
  }
}
