import { S, L, can } from '../state.js';
import { scanButton, bindScan, html, raw, icon, money, nf, qtyf, unitName, toNum, r2, on, $, $$, debounce, toast, busy, emptyState, bookNo, avatar, confirmBox, openModal } from '../ui.js';
import { run, rpc } from '../api.js';
import { pickCustomer, openCustomerForm } from '../forms.js';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('নতুন বিক্রি', 'New sale'));
  const [products, cats, customers, books] = await Promise.all([
    run(S.sb.from('products').select('id,name,photo_url,unit,sell_price,buy_price,stock,min_stock,category_id,barcode,is_quick,track_stock').eq('shop_id', S.shop.id).eq('active', true).order('name')),
    run(S.sb.from('categories').select('id,name').eq('shop_id', S.shop.id).order('name')),
    run(S.sb.from('customers').select('id,name,phone,photo_url,book_id,balance,active').eq('shop_id', S.shop.id).eq('active', true).order('name')),
    run(S.sb.from('credit_books').select('id,number,title').eq('shop_id', S.shop.id).order('number')),
  ]);
  if (!ctx.alive()) return;

  const priceLocked = S.role === 'staff' && !S.shop.allow_price_edit;
  const st = { q: '', cat: '', cart: [], type: 'cash', customer: null, discount: '', paid: '', note: '', online: '', open: false };
  const isWeight = (u) => ['kg', 'liter', 'meter'].includes(u);
  const lineTotal = (l) => r2(toNum(l.qty) * toNum(l.price));
  const calc = () => {
    const sub = r2(st.cart.reduce((a, l) => a + lineTotal(l), 0));
    const disc = Math.min(Math.max(toNum(st.discount), 0), sub);
    const total = r2(sub - disc);
    const paid = st.type === 'cash' ? total : Math.min(Math.max(toNum(st.paid), 0), total);
    const online = st.type === 'cash' ? Math.min(Math.max(toNum(st.online), 0), total) : 0;
    return { sub, disc, total, paid, due: r2(total - paid), online, cash: r2(total - online) };
  };

  el.innerHTML = html`<div class="pos">
    <section class="stack">
      <div class="search">${icon('search')}<input id="q" class="input" placeholder="${L('পণ্য খুঁজুন…', 'Search products…')}" autocomplete="off">${scanButton()}</div>
      ${true ? html`<div class="chips" id="cats"><button class="chip on" data-c="">${L('সব', 'All')}</button><button class="chip" data-c="__quick">${L('ফ্রেশ বাজার', 'Fresh market')}</button>${cats.map((c) => html`<button class="chip" data-c="${c.id}">${c.name}</button>`)}</div>` : ''}
      <div id="qnew"></div><div id="grid"></div>
    </section>
    <aside class="card cart closed" id="cart"></aside>
  </div>
  <button class="cart-bar" id="cartbar"></button>`.toString();

  const grid = $('#grid', el), cart = $('#cart', el), bar = $('#cartbar', el);

  const drawGrid = () => {
    $('#qnew', el).innerHTML = st.cat === '__quick' && can('product') ? html`<a class="btn btn-outline btn-block" href="#/products?new=1&quick=1">${icon('plus', 'i-sm')} ${L('নতুন Quick পণ্য (আলু, মাছ, মাংস…)', 'New quick product (potato, fish, meat…)')}</a>`.toString() : '';
    const q = st.q.trim().toLowerCase();
    const rows = products.filter((p) => (!st.cat || (st.cat === '__quick' ? p.is_quick : p.category_id === st.cat)) && (!q || p.name.toLowerCase().includes(q) || (p.barcode || '').includes(q)));
    if (!products.length) { grid.innerHTML = html`<div class="card">${emptyState('box', L('এখনো কোনো পণ্য নেই', 'No products yet'), L('আগে "পণ্য ও স্টক" থেকে পণ্য যোগ করুন', 'Add products in "Products & Stock" first'))}${can('product') ? html`<div class="center"><a class="btn btn-primary" href="#/products?new=1">${L('পণ্য যোগ করুন', 'Add product')}</a></div>` : ''}</div>`.toString(); return; }
    if (!rows.length) { grid.innerHTML = emptyState('search', L('কোনো পণ্য মেলেনি', 'No match')).toString(); return; }
    grid.innerHTML = html`<div class="prod-grid">${rows.slice(0, 150).map((p) => html`<button class="prod ${(p.track_stock && p.stock <= 0) ? 'out' : ''}" data-add="${p.id}">
      <span class="ph ${p.photo_url ? '' : 'noimg'}">${p.photo_url ? html`<img src="${p.photo_url}" alt="" loading="lazy">` : p.name.trim()[0]}</span>
      <b>${p.name}</b><span class="meta"><span class="price">${money(p.sell_price)}<small class="muted">/${unitName(p.unit)}</small></span></span>
      <span class="meta"><span class="${(p.track_stock && p.stock <= 0) ? 'text-danger' : p.stock <= p.min_stock && p.min_stock > 0 ? 'text-danger' : ''}">${(p.track_stock && p.stock <= 0) ? L('স্টক নেই', 'Out of stock') : p.track_stock ? L('স্টক ', 'Stock ') + qtyf(p.stock) : L('ফ্রেশ', 'Fresh')}</span></span></button>`)}</div>${rows.length > 150 ? html`<p class="muted sm center" style="margin-top:10px">${L('আরও পণ্য দেখতে সার্চ করুন', 'Search to narrow the list')}</p>` : ''}`.toString();
  };

  const drawCart = () => {
    const c = calc();
    const n = st.cart.length;
    cart.className = 'card cart ' + (st.open ? 'sheet-mode' : 'closed');
    cart.innerHTML = html`
      <div class="card-head"><h2>${L('বিল', 'Bill')} ${n ? html`<span class="badge brand">${nf(n, 0)}</span>` : ''}</h2>
        <div class="row"><button class="btn btn-ghost btn-sm only-sheet" id="cclose">${icon('back', 'i-sm')} ${L('পণ্যে ফিরুন', 'Back')}</button>${n ? html`<button class="btn btn-ghost btn-sm" id="cclear">${L('খালি করুন', 'Clear')}</button>` : ''}</div></div>
      ${n ? html`<div>${st.cart.map((l, i) => html`<div class="cart-line" data-i="${i}">
        <div><div class="nm">${l.name}</div><div class="muted xs">${unitName(l.unit)}${l.track === false ? '' : html` · ${L('স্টক', 'stock')} ${qtyf(l.stock)}`}</div></div>
        <div class="right"><b class="num" data-lt="${i}">${money(lineTotal(l))}</b><div><button class="btn btn-ghost btn-sm btn-icon" data-rm="${i}" aria-label="${L('সরান', 'Remove')}">${icon('trash', 'i-sm')}</button></div></div>
        <div class="ctrl"><button class="btn btn-outline btn-sm btn-icon" data-dec="${i}" aria-label="−">${icon('minus', 'i-sm')}</button>
          <input class="input" data-qty="${i}" inputmode="decimal" value="${l.qty}" aria-label="${L('পরিমাণ', 'Quantity')}">
          <button class="btn btn-outline btn-sm btn-icon" data-inc="${i}" aria-label="+">${icon('plus', 'i-sm')}</button>
          <span class="muted xs">×</span><input class="input" data-price="${i}" inputmode="decimal" value="${l.price}" ${priceLocked ? 'readonly' : ''} aria-label="${L('দাম', 'Price')}">
          ${isWeight(l.unit) ? [0.25, 0.5, 1, 2].map((v) => html`<button class="qty-chip" data-set="${i}:${v}">${nf(v, 2)}</button>`) : l.unit === 'gram' ? [100, 250, 500].map((v) => html`<button class="qty-chip" data-set="${i}:${v}">${nf(v, 0)}</button>`) : ''}</div></div>`)}</div>
      <div class="stack" style="gap:12px;margin-top:12px">
        <div class="seg" style="width:100%"><button class="${st.type === 'cash' ? 'on' : ''}" data-type="cash" style="flex:1">${L('নগদ বিক্রি', 'Cash')}</button><button class="${st.type === 'credit' ? 'on' : ''}" data-type="credit" style="flex:1">${L('বাকিতে বিক্রি', 'On credit')}</button></div>
        ${st.type === 'credit' ? html`<div class="row"><button class="btn btn-outline grow" id="pickc" style="justify-content:flex-start">${st.customer ? html`${avatar(st.customer.name, st.customer.photo_url, 'xs')}<span class="truncate">${st.customer.name}</span>` : html`${icon('users', 'i-sm')} ${L('কাস্টমার বাছুন', 'Choose customer')}`}</button></div>
          ${st.customer ? html`<div class="muted sm">${L('বর্তমান বাকি: ', 'Current due: ')}<b class="due">${money(st.customer.balance)}</b></div>` : ''}` : ''}
        <div class="form-grid" style="gap:10px"><div class="field"><label>${L('ছাড় (RM)', 'Discount (RM)')}</label><input class="input" id="disc" inputmode="decimal" value="${st.discount}" placeholder="0" ${priceLocked ? 'readonly' : ''}></div>
          ${st.type === 'cash' ? html`<div class="field"><label>${L('অনলাইন / QR অংশ (RM)', 'Online / QR part (RM)')}</label><input class="input" id="onl" inputmode="decimal" value="${st.online}" placeholder="0"></div>` : ''}
          ${st.type === 'credit' ? html`<div class="field"><label>${L('এখন জমা (ঐচ্ছিক)', 'Paid now')}</label><input class="input" id="paid" inputmode="decimal" value="${st.paid}" placeholder="0"></div>` : ''}
          <div class="field full"><label>${L('নোট (ঐচ্ছিক)', 'Note')}</label><input class="input" id="note" maxlength="200" value="${st.note}"></div></div>
        <div class="totals"><div class="line"><span class="muted">${L('সাব-টোটাল', 'Subtotal')}</span><span class="num" id="t-sub">${money(c.sub)}</span></div>
          <div class="line ${c.disc ? '' : 'hidden'}" id="t-disc-row"><span class="muted">${L('ছাড়', 'Discount')}</span><span class="num" id="t-disc">− ${money(c.disc)}</span></div>
          <div class="line grand"><span>${L('মোট', 'Total')}</span><span class="num" id="t-total">${money(c.total)}</span></div>
          ${st.type === 'cash' && c.online > 0 ? html`<div class="line"><span class="muted">${L('নগদ', 'Cash')}</span><span class="num" id="t-cash">${money(c.cash)}</span></div><div class="line"><span class="muted">${L('অনলাইন / QR', 'Online / QR')}</span><span class="num">${money(c.online)}</span></div>` : ''}
          ${st.type === 'credit' ? html`<div class="line"><span class="muted">${L('বাকি থাকবে', 'Will be due')}</span><span class="num due" id="t-due">${money(c.due)}</span></div>` : ''}</div>
        <button class="btn btn-primary btn-lg btn-block" id="save">${icon('check')} ${L('বিল তৈরি করুন', 'Create bill')}</button></div>`
      : html`<div class="empty" style="padding:26px 10px">${icon('cart')}<b>${L('কার্ট খালি', 'Cart is empty')}</b><span>${L('পণ্যে ট্যাপ করে যোগ করুন', 'Tap a product to add it')}</span></div>${st.open ? html`<button class="btn btn-outline btn-block" id="cclose2">${L('পণ্যে ফিরুন', 'Back to products')}</button>` : ''}`}`.toString();
    const total = c.total;
    bar.innerHTML = html`<span>${icon('cart')} ${L(`${nf(n, 0)}টি পণ্য`, `${nf(n, 0)} items`)}</span><span>${money(total)} →</span>`.toString();
    bar.style.display = n && !st.open ? '' : 'none';
  };
  const liveTotals = () => {
    const c = calc();
    st.cart.forEach((l, i) => { const e = $(`[data-lt="${i}"]`, cart); if (e) e.textContent = money(lineTotal(l)); });
    const set = (id, v) => { const e = $(id, cart); if (e) e.textContent = v; };
    set('#t-sub', money(c.sub)); set('#t-disc', '− ' + money(c.disc)); set('#t-total', money(c.total)); set('#t-due', money(c.due));
    const dr = $('#t-disc-row', cart); if (dr) dr.classList.toggle('hidden', !c.disc);
    bar.innerHTML = html`<span>${icon('cart')} ${L(`${nf(st.cart.length, 0)}টি পণ্য`, `${nf(st.cart.length, 0)} items`)}</span><span>${money(c.total)} →</span>`.toString();
  };

  const add = (id) => {
    const p = products.find((x) => x.id === id); if (!p) return;
    const ex = st.cart.find((l) => l.id === id);
    if (ex) ex.qty = r2(toNum(ex.qty) + 1); else st.cart.push({ id, name: p.name, unit: p.unit, price: p.sell_price, qty: 1, stock: p.stock, track: p.track_stock });
    drawCart();
    if (navigator.vibrate) navigator.vibrate(8);
  };

  // events
  const byCode = (code) => {
    const c = String(code).trim(); const p = products.find((x) => x.barcode === c);
    if (p) { add(p.id); toast(`${p.name} +1`, { type: 'ok', key: 'scan' }); return true; }
    return false;
  };
  const unknown = async (code) => {
    if (!can('product')) return toast(L('এই বারকোডের পণ্য নেই: ', 'No product with this barcode: ') + code, { type: 'err' });
    let cp = null; try { cp = await rpc('cat_find', { p_shop: S.shop.id, p_barcode: code }); } catch (e) { /* */ }
    if (cp) {
      const m = openModal({ title: L('ক্যাটালগে আছে', 'Found in catalog'), body: html`<div class="stack" style="gap:12px"><div class="row">${cp.photo_url ? html`<span class="avatar sm"><img src="${cp.photo_url}" alt=""></span>` : ''}<div><b>${cp.name}</b><div class="muted xs">${unitName(cp.unit)} · ${cp.barcode}</div></div></div>
        <div class="form-grid"><div class="field"><label>${L('বিক্রয়মূল্য', 'Selling price')} *</label><input class="input lg" id="cps" inputmode="decimal" placeholder="0"></div><div class="field"><label>${L('স্টক (ঐচ্ছিক)', 'Stock (optional)')}</label><input class="input lg" id="cpk" inputmode="decimal" placeholder="0"></div></div><div class="err-box hidden" id="cpe"></div></div>`,
        footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="cpg">${L('যোগ করে বিলে নিন', 'Add & put in bill')}</button>`,
        onMount: (mm) => { $('#cps', mm).focus(); $('#cpg', mm).onclick = (ev) => busy(ev.currentTarget, async () => {
          const price = toNum($('#cps', mm).value); const er = $('#cpe', mm);
          if (!(price > 0)) { er.textContent = L('দাম লিখুন', 'Enter the price'); er.classList.remove('hidden'); return; }
          try {
            await rpc('cat_add', { p_shop: S.shop.id, p_items: [{ id: cp.id, sell_price: price, stock: toNum($('#cpk', mm).value) }] });
            const np = (await run(S.sb.from('products').select('id,name,photo_url,unit,sell_price,buy_price,stock,min_stock,category_id,barcode,is_quick,track_stock').eq('shop_id', S.shop.id).eq('barcode', cp.barcode))).at(0);
            m.close(); if (np) { products.push(np); add(np.id); toast(np.name + ' +1', { type: 'ok' }); }
          } catch (e) { er.textContent = e.message; er.classList.remove('hidden'); }
        }); } });
      return;
    }
    const r = await confirmBox({ title: L('অজানা বারকোড', 'Unknown barcode'), message: L(`${code} কোডের কোনো পণ্য নেই। নতুন পণ্য হিসেবে যোগ করবেন?`, `No product has code ${code}. Register it as a new product?`) });
    if (r.ok) location.hash = '#/products?new=1&barcode=' + encodeURIComponent(code);
  };
  let lastUnknown = null;
  const scanOne = (code) => {
    const c = String(code).trim(); const p = products.find((x) => x.barcode === c);
    if (!p) { lastUnknown = c; return { ok: false, text: L('অচেনা বারকোড: ', 'Unknown barcode: ') + c }; }
    add(p.id); const l = st.cart.find((x) => x.id === p.id);
    return { ok: true, text: `${p.name} × ${qtyf(l.qty)}`, total: `${L('কার্টে', 'Cart')} ${st.cart.length} · ${money(calc().total)}` };
  };
  bindScan(el, scanOne, { continuous: true, onEnd: () => { const c = lastUnknown; lastUnknown = null; if (c) unknown(c); } });
  if (/[?&]scan=1/.test(location.hash)) { history.replaceState(null, '', '#/pos'); const sb = el.querySelector('[data-scan]'); if (sb) setTimeout(() => sb.click(), 150); }
  $('#q', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = e.target.value.trim(); if (v && byCode(v)) { e.target.value = ''; st.q = ''; drawGrid(); } } });
  $('#q', el).oninput = debounce((e) => { st.q = e.target.value; drawGrid(); }, 120);
  on(el, 'click', '#cats .chip', (e, b) => { st.cat = b.dataset.c; $$('#cats .chip', el).forEach((x) => x.classList.toggle('on', x === b)); drawGrid(); });
  on(el, 'click', '[data-add]', (e, b) => add(b.dataset.add));
  on(el, 'click', '#cartbar', () => { st.open = true; drawCart(); window.scrollTo(0, 0); });
  on(cart, 'click', '#cclose, #cclose2', () => { st.open = false; drawCart(); });
  on(cart, 'click', '#cclear', () => { st.cart = []; st.customer = null; drawCart(); });
  on(cart, 'click', '[data-rm]', (e, b) => { st.cart.splice(+b.dataset.rm, 1); drawCart(); });
  on(cart, 'click', '[data-inc]', (e, b) => { const l = st.cart[+b.dataset.inc]; l.qty = r2(toNum(l.qty) + 1); drawCart(); });
  on(cart, 'click', '[data-dec]', (e, b) => { const l = st.cart[+b.dataset.dec]; l.qty = Math.max(0, r2(toNum(l.qty) - 1)); if (l.qty === 0) st.cart.splice(+b.dataset.dec, 1); drawCart(); });
  on(cart, 'click', '[data-set]', (e, b) => { const [i, v] = b.dataset.set.split(':'); st.cart[+i].qty = +v; drawCart(); });
  on(cart, 'click', '[data-type]', (e, b) => { st.type = b.dataset.type; drawCart(); });
  cart.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.qty !== undefined) st.cart[+t.dataset.qty].qty = t.value;
    else if (t.dataset.price !== undefined) st.cart[+t.dataset.price].price = t.value;
    else if (t.id === 'disc') st.discount = t.value; else if (t.id === 'paid') st.paid = t.value; else if (t.id === 'onl') { st.online = t.value; return; } else if (t.id === 'note') st.note = t.value;
    else return;
    liveTotals();
  });
  cart.addEventListener('change', (e) => { if (e.target.id === 'onl') { drawCart(); return; } if (e.target.dataset.qty !== undefined || e.target.dataset.price !== undefined) { st.cart = st.cart.filter((l) => toNum(l.qty) > 0); drawCart(); } });
  const choose = async () => {
    const c = await pickCustomer({ customers, books, onNew: (done) => openCustomerForm({ books, onSaved: (nc) => { nc.balance = 0; customers.push(nc); done(nc); } }) });
    if (c) { st.customer = c; drawCart(); }
  };
  on(cart, 'click', '#pickc', choose);
  on(cart, 'click', '#save', async (e, btn) => {
    const c = calc();
    if (!st.cart.length) return;
    if (st.cart.some((l) => toNum(l.qty) <= 0)) return toast(L('পরিমাণ ঠিক করুন', 'Fix the quantities'), { type: 'err' });
    if (st.type === 'credit' && !st.customer) { toast(L('বাকিতে বিক্রি করতে কাস্টমার বাছাই করুন', 'Choose a customer for a credit sale'), { type: 'err' }); return choose(); }
    await busy(btn, async () => {
      try {
        const r = await rpc('create_sale', {
          p_shop: S.shop.id, p_type: st.type, p_customer: st.customer ? st.customer.id : null,
          p_discount: c.disc, p_paid: st.type === 'credit' ? c.paid : null, p_online: c.online, p_note: st.note.trim() || null,
          p_items: st.cart.map((l) => ({ product_id: l.id, qty: toNum(l.qty), unit_price: toNum(l.price) })),
        });
        toast(L('বিল তৈরি হয়েছে: ', 'Bill created: ') + r.invoice_no, { type: 'ok' });
        ctx.go('bills/' + r.id);
      } catch (err) { toast(err.message, { type: 'err' }); }
    });
  });

  drawGrid(); drawCart();
}
