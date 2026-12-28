import { S, L, can } from '../state.js';
import { scanButton, bindScan, html, raw, icon, money, nf, qtyf, unitName, UNITS, toNum, on, $, debounce, toast, busy, emptyState, confirmBox, openModal, fdatetime, downloadCSV, parseCSV } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';
import { photoField, bindPhoto } from '../forms.js';

export const REASON = () => ({
  purchase: L('কেনাকাটা', 'Purchase'), purchase_void: L('কেনা বাতিল', 'Purchase cancelled'), sale: L('বিক্রি', 'Sale'), sale_void: L('বিল বাতিল', 'Sale cancelled'),
  adjust: L('সমন্বয়', 'Adjustment'), opening: L('শুরুর স্টক', 'Opening stock'), damage: L('নষ্ট / ক্ষতি', 'Damaged / lost'), return: L('ফেরত', 'Return'), stocktake: L('স্টক গণনা', 'Stock count'),
});

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('পণ্য ও স্টক', 'Products & Stock'));
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const st = { q: '', cat: '', low: qs.get('low') === '1', inactive: false };
  let products = [], cats = [];
  const seeCost = can('seeCost');

  const load = async () => {
    [products, cats] = await Promise.all([
      run(S.sb.from('products').select('*').eq('shop_id', S.shop.id).order('name')),
      run(S.sb.from('categories').select('id,name').eq('shop_id', S.shop.id).order('name')),
    ]);
  };
  await load(); if (!ctx.alive()) return;

  el.innerHTML = html`<div class="stack">
    <div class="page-head"><div><h1>${L('পণ্য ও স্টক', 'Products & Stock')}</h1><div class="sub" id="psub"></div></div>
      <div class="actions"><button class="btn btn-outline btn-sm" id="exp">${icon('download', 'i-sm')} CSV</button>
        ${can('product') ? html`<a class="btn btn-outline btn-sm" href="#/catalog">${icon('box', 'i-sm')} ${L('ক্যাটালগ থেকে', 'From catalog')}<span class="badge bad hidden" id="newcat" style="margin-left:6px"></span></a><button class="btn btn-outline btn-sm" id="imp">${icon('upload', 'i-sm')} ${L('ইমপোর্ট', 'Import')}</button><button class="btn btn-primary" id="new">${icon('plus', 'i-sm')} ${L('নতুন পণ্য', 'New product')}</button>` : ''}</div></div>
    <div class="card stack" style="gap:12px"><div class="search">${icon('search')}<input id="q" class="input" placeholder="${L('পণ্যের নাম খুঁজুন…', 'Search products…')}" autocomplete="off">${scanButton()}</div>
      <div class="chips" id="chips"></div></div>
    <div class="card pad0" id="tbl"></div></div>`.toString();

  if (can('product')) {
    rpc('cat_new_count', { p_shop: S.shop.id }).then((n) => { const b = $('#newcat', el); if (b && n > 0) { b.textContent = nf(n, 0); b.classList.remove('hidden'); } }).catch(() => {});
  }

  const drawChips = () => {
    $('#chips', el).innerHTML = html`<button class="chip ${!st.cat && !st.low ? 'on' : ''}" data-c="">${L('সব', 'All')}</button>
      <button class="chip ${st.low ? 'on' : ''}" data-low="1">${L('স্টক কম', 'Low stock')}<span class="cnt">${nf(products.filter((p) => p.active && p.min_stock > 0 && p.stock <= p.min_stock).length, 0)}</span></button>
      ${cats.map((c) => html`<button class="chip ${st.cat === c.id ? 'on' : ''}" data-c="${c.id}">${c.name}</button>`)}
      <button class="chip ${st.inactive ? 'on' : ''}" data-inactive="1">${L('নিষ্ক্রিয়', 'Inactive')}</button>`.toString();
  };
  const draw = () => {
    const q = st.q.trim().toLowerCase();
    const rows = products.filter((p) => p.active !== st.inactive && (!st.cat || p.category_id === st.cat) && (!st.low || (p.min_stock > 0 && p.stock <= p.min_stock)) && (!q || (p.barcode || '').includes(q) || p.name.toLowerCase().includes(q)));
    const cn = Object.fromEntries(cats.map((c) => [c.id, c.name]));
    $('#psub', el).textContent = L(`${nf(products.filter((p) => p.active).length, 0)}টি পণ্য`, `${nf(products.filter((p) => p.active).length, 0)} products`);
    $('#tbl', el).innerHTML = rows.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('পণ্য', 'Product')}</th><th>${L('ক্যাটাগরি', 'Category')}</th>${seeCost ? html`<th class="r">${L('ক্রয়মূল্য', 'Buy')}</th>` : ''}<th class="r">${L('বিক্রয়মূল্য', 'Sell')}</th><th class="r">${L('স্টক', 'Stock')}</th><th></th></tr></thead><tbody>
      ${rows.map((p) => { const low = p.min_stock > 0 && p.stock <= p.min_stock; return html`<tr>
        <td class="full"><div class="row">${p.photo_url ? html`<span class="avatar sm"><img src="${p.photo_url}" alt="" loading="lazy"></span>` : html`<span class="avatar sm">${p.name.trim()[0]}</span>`}<div class="grow"><b>${p.name}</b><div class="muted xs">${unitName(p.unit)}</div></div></div></td>
        <td data-l="${L('ক্যাটাগরি', 'Category')}" class="muted sm">${cn[p.category_id] || '—'}</td>
        ${seeCost ? html`<td class="r num" data-l="${L('ক্রয়', 'Buy')}">${money(p.buy_price)}</td>` : ''}
        <td class="r num" data-l="${L('বিক্রয়', 'Sell')}">${money(p.sell_price)}</td>
        <td class="r" data-l="${L('স্টক', 'Stock')}">${p.track_stock === false ? html`<span class="badge">${L('ফ্রেশ', 'Fresh')}</span>` : html`<span class="badge ${p.stock <= 0 ? 'bad' : low ? 'warn' : 'ok'}">${qtyf(p.stock)} ${unitName(p.unit)}</span>`}</td>
        <td class="r full nowrap"><button class="btn btn-ghost btn-sm" data-stock="${p.id}">${icon('box', 'i-sm')} ${L('স্টক', 'Stock')}</button><button class="btn btn-ghost btn-sm btn-icon" data-hist="${p.id}" aria-label="${L('ইতিহাস', 'History')}">${icon('clock', 'i-sm')}</button>${can('product') ? html`<button class="btn btn-ghost btn-sm btn-icon" data-edit="${p.id}" aria-label="${L('সম্পাদনা', 'Edit')}">${icon('edit', 'i-sm')}</button>` : ''}</td></tr>`; })}</tbody></table></div>`.toString()
      : emptyState('box', products.length ? L('কোনো পণ্য মেলেনি', 'No products match') : L('এখনো কোনো পণ্য নেই', 'No products yet'), products.length ? '' : L('"নতুন পণ্য" চেপে প্রথম পণ্য যোগ করুন', 'Tap “New product” to add your first one')).toString();
  };
  drawChips(); draw();

  // ---- product form ----
  const productForm = (p, pre = {}) => {
    const isNew = !p;
    const c = p || { unit: 'piece', buy_price: '', sell_price: '', min_stock: '', ...pre };
    const m = openModal({
      title: isNew ? L('নতুন পণ্য', 'New product') : L('পণ্য সম্পাদনা', 'Edit product'), wide: true,
      body: html`<form id="pf" class="form-grid" novalidate>
        <div class="field full"><label>${L('পণ্যের নাম', 'Product name')} *</label><input class="input" id="pn" maxlength="120" value="${c.name || ''}"></div>
        <div class="field"><label>${L('ক্যাটাগরি', 'Category')}</label><select class="select" id="pc"><option value="">${L('— নেই —', '— None —')}</option>${cats.map((x) => html`<option value="${x.id}" ${x.id === c.category_id ? 'selected' : ''}>${x.name}</option>`)}<option value="__new">${L('+ নতুন ক্যাটাগরি…', '+ New category…')}</option></select></div>
        <div class="field"><label>${L('একক (ইউনিট)', 'Unit')}</label><select class="select" id="pu">${UNITS.map((u) => html`<option value="${u[0]}" ${u[0] === c.unit ? 'selected' : ''}>${S.lang === 'bn' ? u[1] : u[2]}</option>`)}<option value="__c" ${UNITS.some((u) => u[0] === c.unit) ? '' : 'selected'}>${L('অন্য (নিজে লিখুন)', 'Other (type)')}</option></select>
          <input class="input ${UNITS.some((u) => u[0] === c.unit) ? 'hidden' : ''}" id="pucx" style="margin-top:6px" maxlength="20" placeholder="${L('যেমন: ৫০০ গ্রাম প্যাক, ১.৫ লিটার', 'e.g. 500g pack, 1.5 L')}" value="${UNITS.some((u) => u[0] === c.unit) ? '' : c.unit}"></div>
        <div class="field full"><label>${L('বারকোড (না থাকলে খালি রাখুন)', 'Barcode (leave empty if none)')}</label><div class="search" style="margin:0"><input class="input" id="pbar" inputmode="numeric" maxlength="64" autocomplete="off" value="${c.barcode || ''}">${scanButton()}</div></div>
        <label class="check full"><input type="checkbox" id="pq" ${c.is_quick ? 'checked' : ''}> <span>${L('ফ্রেশ বাজারের পণ্য (বারকোড ছাড়া, স্টক হিসাব নেই)', 'Fresh-market quick product (no barcode, no stock tracking)')}</span></label>
        <div class="field hidden full" id="ncw"><label>${L('নতুন ক্যাটাগরির নাম', 'New category name')}</label><input class="input" id="nc" maxlength="60"></div>
        <div class="field"><label>${L('ক্রয়মূল্য (প্রতি ইউনিট)', 'Purchase price (per unit)')}</label><input class="input" id="pb" inputmode="decimal" value="${c.buy_price}" placeholder="0"></div>
        <div class="field"><label>${L('বিক্রয়মূল্য (প্রতি ইউনিট)', 'Selling price (per unit)')} *</label><input class="input" id="ps" inputmode="decimal" value="${c.sell_price}" placeholder="0"></div>
        ${isNew ? html`<div class="field"><label>${L('শুরুর স্টক', 'Opening stock')}</label><input class="input" id="po" inputmode="decimal" placeholder="0"></div>` : ''}
        <div class="field"><label>${L('ন্যূনতম স্টক (এর নিচে গেলে সতর্কতা)', 'Minimum stock alert')}</label><input class="input" id="pm" inputmode="decimal" value="${c.min_stock}" placeholder="0"></div>
        ${photoField(c.photo_url, L('পণ্যের ছবি', 'Product photo'))}<div class="err-box hidden full" id="perr"></div></form>`,
      footer: html`${!isNew ? html`<button class="btn btn-soft-danger" id="pact" style="margin-right:auto">${p.active ? L('নিষ্ক্রিয় করুন', 'Deactivate') : L('আবার চালু করুন', 'Reactivate')}</button>` : ''}<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="psave">${L('সংরক্ষণ', 'Save')}</button>`,
      onMount: (mm) => {
        const getPhoto = bindPhoto(mm, c.photo_url);
        bindScan(mm, (code) => { $('#pbar', mm).value = code; });
        $('#pu', mm).onchange = (e) => $('#pucx', mm).classList.toggle('hidden', e.target.value !== '__c');
        $('#pc', mm).onchange = (e) => $('#ncw', mm).classList.toggle('hidden', e.target.value !== '__new');
        const fail = (t) => { const e = $('#perr', mm); e.textContent = t; e.classList.remove('hidden'); };
        const save = (btn) => busy(btn, async () => {
          const name = $('#pn', mm).value.trim();
          if (!name) return fail(L('পণ্যের নাম লিখুন', 'Enter the product name'));
          const sell = toNum($('#ps', mm).value);
          if (sell < 0) return fail(L('দাম ঠিক নয়', 'Invalid price'));
          try {
            let category_id = $('#pc', mm).value || null;
            if (category_id === '__new') {
              const cn = $('#nc', mm).value.trim();
              if (!cn) return fail(L('ক্যাটাগরির নাম লিখুন', 'Enter the category name'));
              const ex = cats.find((x) => x.name.toLowerCase() === cn.toLowerCase());
              category_id = ex ? ex.id : (await run(S.sb.from('categories').insert({ shop_id: S.shop.id, name: cn }).select())).at(0).id;
            }
            const barcode = $('#pbar', mm).value.trim() || null;
            if (barcode && (barcode.length < 4 || barcode.length > 64)) return fail(L('বারকোড কমপক্ষে ৪ অক্ষরের হতে হবে'.replace('৪', '4'), 'Barcode must be at least 4 characters'));
            const quick = $('#pq', mm).checked;
            const row = { name, barcode: quick ? null : barcode, is_quick: quick, track_stock: !quick, category_id, unit: $('#pu', mm).value === '__c' ? ($('#pucx', mm).value.trim() || 'piece') : $('#pu', mm).value, buy_price: toNum($('#pb', mm).value), sell_price: sell, min_stock: toNum($('#pm', mm).value), photo_url: await getPhoto() };
            if (isNew) {
              const created = (await run(S.sb.from('products').insert({ ...row, shop_id: S.shop.id }).select())).at(0);
              const open = toNum($('#po', mm).value);
              if (open > 0) await rpc('adjust_stock', { p_shop: S.shop.id, p_product: created.id, p_change: open, p_reason: 'opening', p_note: null });
            } else await run(S.sb.from('products').update(row).eq('id', p.id));
            m.close(); toast(L('সংরক্ষণ হয়েছে', 'Saved'), { type: 'ok' }); await load(); drawChips(); draw();
          } catch (e) { fail(e.message); }
        });
        $('#psave', mm).onclick = (e) => save(e.currentTarget);
        $('#pf', mm).onsubmit = (e) => { e.preventDefault(); save($('#psave', mm)); };
        const pa = $('#pact', mm);
        if (pa) pa.onclick = async () => {
          const r = await confirmBox({ title: p.active ? L('পণ্য নিষ্ক্রিয় করবেন?', 'Deactivate product?') : L('পণ্য চালু করবেন?', 'Reactivate product?'), message: p.active ? L('বিক্রির তালিকা থেকে সরে যাবে, কিন্তু পুরোনো বিলের হিসাব ঠিক থাকবে।', 'It disappears from the sales list; old bills stay intact.') : L('পণ্যটি আবার বিক্রির তালিকায় আসবে।', 'It will appear in the sales list again.'), danger: p.active });
          if (!r.ok) return;
          try { await run(S.sb.from('products').update({ active: !p.active }).eq('id', p.id)); m.close(); await load(); drawChips(); draw(); } catch (e) { toast(e.message, { type: 'err' }); }
        };
      },
    });
  };

  // ---- stock adjust ----
  const stockForm = (p) => {
    let mode = 'add';
    const m = openModal({
      title: L('স্টক আপডেট: ', 'Update stock: ') + p.name,
      body: html`<div class="stack" style="gap:14px"><div class="info-box">${L('বর্তমান স্টক: ', 'Current stock: ')}<b>${qtyf(p.stock)} ${unitName(p.unit)}</b></div>
        <div class="seg" id="smode" style="width:100%"><button class="on" data-m="add" style="flex:1">${L('বাড়ান', 'Add')}</button><button data-m="sub" style="flex:1">${L('কমান', 'Remove')}</button>${can('stocktake') ? html`<button data-m="set" style="flex:1">${L('গণনা (ঠিক করুন)', 'Set exact')}</button>` : ''}</div>
        <div class="field"><label id="qlbl">${L('কত', 'Quantity')} (${unitName(p.unit)})</label><input class="input lg" id="sq" inputmode="decimal" placeholder="0"></div>
        <div class="field" id="rw"><label>${L('কারণ', 'Reason')}</label><select class="select" id="sr"><option value="adjust">${L('সমন্বয়', 'Adjustment')}</option><option value="return">${L('ফেরত', 'Return')}</option><option value="damage">${L('নষ্ট / ক্ষতি', 'Damaged / lost')}</option><option value="opening">${L('শুরুর স্টক', 'Opening stock')}</option></select></div>
        <div class="field"><label>${L('নোট (ঐচ্ছিক)', 'Note')}</label><input class="input" id="sn" maxlength="200"></div><div class="err-box hidden" id="serr"></div></div>`,
      footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="ssave">${L('সংরক্ষণ', 'Save')}</button>`,
      onMount: (mm) => {
        on(mm, 'click', '#smode button', (e, b) => { mode = b.dataset.m; mm.querySelectorAll('#smode button').forEach((x) => x.classList.toggle('on', x === b)); $('#rw', mm).classList.toggle('hidden', mode === 'set'); $('#qlbl', mm).textContent = (mode === 'set' ? L('এখন আসলে কত আছে', 'Actual quantity now') : L('কত', 'Quantity')) + ` (${unitName(p.unit)})`; });
        $('#ssave', mm).onclick = (ev) => busy(ev.currentTarget, async () => {
          const q = toNum($('#sq', mm).value); const note = $('#sn', mm).value.trim() || null;
          const fail = (t) => { const e = $('#serr', mm); e.textContent = t; e.classList.remove('hidden'); };
          if (mode !== 'set' && q <= 0) return fail(L('পরিমাণ লিখুন', 'Enter a quantity'));
          if (mode === 'set' && $('#sq', mm).value.trim() === '') return fail(L('পরিমাণ লিখুন', 'Enter a quantity'));
          try {
            if (mode === 'set') await rpc('set_stock', { p_shop: S.shop.id, p_product: p.id, p_new_qty: q, p_note: note });
            else await rpc('adjust_stock', { p_shop: S.shop.id, p_product: p.id, p_change: mode === 'add' ? q : -q, p_reason: $('#sr', mm).value, p_note: note });
            m.close(); toast(L('স্টক আপডেট হয়েছে', 'Stock updated'), { type: 'ok' }); await load(); drawChips(); draw();
          } catch (e) { fail(e.message); }
        });
      },
    });
  };

  const history = async (p) => {
    const m = openModal({ title: L('স্টক ইতিহাস: ', 'Stock history: ') + p.name, wide: true, body: html`<div class="loading"><div class="spinner"></div></div>` });
    try {
      const rows = await run(S.sb.from('stock_movements').select('*').eq('shop_id', S.shop.id).eq('product_id', p.id).order('created_at', { ascending: false }).limit(100));
      m.setBody(rows.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('সময়', 'When')}</th><th>${L('কারণ', 'Reason')}</th><th class="r">${L('পরিবর্তন', 'Change')}</th><th class="r">${L('এরপর স্টক', 'Stock after')}</th></tr></thead><tbody>${rows.map((r) => html`<tr><td class="sm">${fdatetime(r.created_at)}</td><td>${REASON()[r.reason] || r.reason}${r.note ? html`<div class="muted xs">${r.note}</div>` : ''}</td><td class="r num ${r.qty_change < 0 ? 'text-danger' : 'text-ok'} bold">${r.qty_change > 0 ? '+' : ''}${qtyf(r.qty_change)}</td><td class="r num">${qtyf(r.stock_after)}</td></tr>`)}</tbody></table></div>` : emptyState('clock', L('কোনো ইতিহাস নেই', 'No history yet')));
    } catch (e) { m.setBody(html`<div class="err-box">${e.message}</div>`); }
  };

  // ---- CSV import / export ----
  const exportCsv = async () => {
    const rows = await fetchAll(() => S.sb.from('products').select('*').eq('shop_id', S.shop.id).order('name'));
    const cn = Object.fromEntries(cats.map((c) => [c.id, c.name]));
    downloadCSV('products.csv', [['name', 'category', 'unit', 'buy_price', 'sell_price', 'stock', 'min_stock', 'active'], ...rows.map((p) => [p.name, cn[p.category_id] || '', p.unit, p.buy_price, p.sell_price, p.stock, p.min_stock, p.active])]);
  };
  const importCsv = () => {
    const m = openModal({
      title: L('পণ্য ইমপোর্ট (CSV)', 'Import products (CSV)'),
      body: html`<div class="stack" style="gap:12px"><p class="sm muted">${L('কলাম: name, category, unit, buy_price, sell_price, stock, min_stock। Excel থেকে "CSV" হিসেবে সেভ করে দিন।', 'Columns: name, category, unit, buy_price, sell_price, stock, min_stock. Save from Excel as CSV.')}</p>
        <button class="btn btn-outline btn-sm" id="tpl" style="align-self:flex-start">${icon('download', 'i-sm')} ${L('নমুনা ফাইল', 'Sample file')}</button>
        <input type="file" id="cf" accept=".csv,text/csv" class="input"><div id="cprev" class="muted sm"></div><div class="err-box hidden" id="cerr"></div></div>`,
      footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="cgo" disabled>${L('ইমপোর্ট করুন', 'Import')}</button>`,
      onMount: (mm) => {
        let parsed = [];
        $('#tpl', mm).onclick = () => downloadCSV('products-sample.csv', [['name', 'category', 'unit', 'buy_price', 'sell_price', 'stock', 'min_stock'], ['চাল (মিনিকেট)', 'মুদি', 'kg', 50, 60, 100, 20], ['সাবান', 'প্রসাধনী', 'piece', 20, 30, 24, 6]]);
        $('#cf', mm).onchange = async (e) => {
          const f = e.target.files[0]; if (!f) return;
          const rows = parseCSV(await f.text());
          const head = rows[0].map((h) => h.trim().toLowerCase());
          const idx = (k) => head.indexOf(k);
          if (idx('name') < 0) { const x = $('#cerr', mm); x.textContent = L('"name" কলাম পাওয়া যায়নি', 'Column "name" not found'); x.classList.remove('hidden'); return; }
          parsed = rows.slice(1).filter((r) => (r[idx('name')] || '').trim()).map((r) => ({ name: r[idx('name')].trim(), category: idx('category') >= 0 ? (r[idx('category')] || '').trim() : '', unit: idx('unit') >= 0 && UNITS.some((u) => u[0] === (r[idx('unit')] || '').trim()) ? r[idx('unit')].trim() : 'piece', buy: toNum(r[idx('buy_price')]), sell: toNum(r[idx('sell_price')]), stock: toNum(r[idx('stock')]), min: toNum(r[idx('min_stock')]) }));
          $('#cprev', mm).textContent = L(`${nf(parsed.length, 0)}টি পণ্য পাওয়া গেছে`, `${nf(parsed.length, 0)} products found`);
          $('#cgo', mm).disabled = !parsed.length;
        };
        $('#cgo', mm).onclick = (ev) => busy(ev.currentTarget, async () => {
          try {
            const have = new Map(cats.map((c) => [c.name.toLowerCase(), c.id]));
            for (const name of [...new Set(parsed.map((p) => p.category).filter(Boolean))]) if (!have.has(name.toLowerCase())) have.set(name.toLowerCase(), (await run(S.sb.from('categories').insert({ shop_id: S.shop.id, name }).select())).at(0).id);
            const created = await run(S.sb.from('products').insert(parsed.map((p) => ({ shop_id: S.shop.id, name: p.name, category_id: p.category ? have.get(p.category.toLowerCase()) : null, unit: p.unit, buy_price: p.buy, sell_price: p.sell, min_stock: p.min }))).select('id'));
            for (let i = 0; i < created.length; i++) if (parsed[i].stock > 0) await rpc('adjust_stock', { p_shop: S.shop.id, p_product: created[i].id, p_change: parsed[i].stock, p_reason: 'opening', p_note: 'CSV' });
            m.close(); toast(L('ইমপোর্ট সম্পন্ন', 'Import complete'), { type: 'ok' }); await load(); drawChips(); draw();
          } catch (e) { const x = $('#cerr', mm); x.textContent = e.message; x.classList.remove('hidden'); }
        });
      },
    });
  };

  bindScan(el, (code) => { const f = products.find((x) => x.barcode === code); if (f) productForm(f); else if (can('product')) productForm(null, { barcode: code }); else toast(L('এই বারকোডের পণ্য নেই', 'No product with this barcode'), { type: 'err' }); });
  if (qs.get('new') === '1' && can('product')) productForm(null, qs.get('quick') === '1' ? { is_quick: true, unit: 'kg', buy_price: '', sell_price: '', min_stock: '' } : { barcode: qs.get('barcode') || '' });
  $('#q', el).addEventListener('input', debounce((e) => { st.q = e.target.value; draw(); }, 120));
  on(el, 'click', '#chips .chip', (e, b) => {
    if (b.dataset.low) st.low = !st.low; else if (b.dataset.inactive) st.inactive = !st.inactive; else { st.cat = b.dataset.c; st.low = false; }
    drawChips(); draw();
  });
  const byId = (id) => products.find((p) => p.id === id);
  on(el, 'click', '[data-edit]', (e, b) => productForm(byId(b.dataset.edit)));
  on(el, 'click', '[data-stock]', (e, b) => stockForm(byId(b.dataset.stock)));
  on(el, 'click', '[data-hist]', (e, b) => history(byId(b.dataset.hist)));
  const nb = $('#new', el); if (nb) nb.onclick = () => productForm(null);
  const ib = $('#imp', el); if (ib) ib.onclick = importCsv;
  $('#exp', el).onclick = (e) => busy(e.currentTarget, exportCsv);
  if (qs.get('new') === '1' && can('product')) productForm(null);
}
