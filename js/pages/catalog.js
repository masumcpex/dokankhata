import { S, L } from '../state.js';
import { html, icon, nf, unitName, UNITS, toNum, on, $, debounce, toast, busy, emptyState, openModal, scanButton, bindScan, scanBarcode, confirmBox } from '../ui.js';
import { rpc, resizeImage } from '../api.js';
import { photoField } from '../forms.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const thumb = (p) => (p.photo_url ? html`<span class="avatar sm"><img src="${p.photo_url}" alt="" loading="lazy"></span>` : html`<span class="avatar sm">${(p.name || '?').trim()[0]}</span>`);
const PAGE = 60;

const CATMAP = [[/beverage|drink|juice|water|soda|tea|coffee/, 'Drinks'], [/snack|chip|crisp|nut/, 'Snacks'], [/noodle|pasta|instant/, 'Noodles'], [/biscuit|cookie|cracker|wafer/, 'Biscuits'], [/dairy|milk|yogurt|cheese/, 'Dairy'], [/chocolate|candy|confection|sweet/, 'Sweets'], [/sauce|condiment|spread|jam|oil/, 'Sauces & Oil'], [/cereal|rice|flour|bread/, 'Staples']];
const catOf = (tags) => { const t = (tags || []).map((x) => String(x).replace(/^[a-z]{2}:/, '').replace(/-/g, ' ')); const j = t.join(' | ').toLowerCase(); for (const [re, n] of CATMAP) if (re.test(j)) return n; const f = t[0] || ''; return f ? f.charAt(0).toUpperCase() + f.slice(1, 40) : ''; };

// Free, open product database (Open Food Facts). Returns null if the barcode is unknown; throws on network errors.
export async function offLookup(code) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=product_name,product_name_en,brands,quantity,categories_tags,image_front_small_url,image_front_url', { signal: ctl.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); const p = j && j.product;
    if (!p || j.status !== 1) return null;
    let name = String(p.product_name_en || p.product_name || '').trim();
    const brand = String(p.brands || '').split(',')[0].trim();
    if (!name && !brand) return null;
    if (brand && !name.toLowerCase().includes(brand.toLowerCase())) name = (brand + ' ' + name).trim();
    const q = String(p.quantity || '').trim();
    if (q && !name.toLowerCase().includes(q.toLowerCase().replace(/\s+/g, ''))) name = (name + ' ' + q).trim();
    return { name: name.slice(0, 120), category: catOf(p.categories_tags).slice(0, 60), photo: p.image_front_small_url || p.image_front_url || null };
  } catch (e) { throw new Error(e.name === 'AbortError' ? L('নেটওয়ার্ক ধীর, আবার চেষ্টা করুন', 'Network slow, try again') : L('ইন্টারনেট সমস্যা', 'Network problem')); } finally { clearTimeout(tm); }
}

async function uploadCatalogPhoto(file) {
  const blob = await resizeImage(file, 640, 0.8, 120 * 1024);
  const path = `catalog/${crypto.randomUUID()}.jpg`;
  const r = await S.sb.storage.from('catalog-assets').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (r.error) throw new Error(L('ছবি আপলোড হয়নি (patch-v11.sql চালিয়েছেন তো?)', 'Photo upload failed (did you run patch-v11.sql?)'));
  return S.sb.storage.from('catalog-assets').getPublicUrl(path).data.publicUrl;
}

export async function renderAdmin(ctx) {
  const { el } = ctx; ctx.title(L('পণ্য ক্যাটালগ', 'Product catalog'));
  const st = { q: '', items: [], total: 0, cats: [] };
  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('মাস্টার ক্যাটালগ', 'Master catalog')}</h1><div class="sub" id="csub"></div></div>
    <div class="actions"><button class="btn btn-outline" id="cquick">${icon('barcode', 'i-sm')} ${L('দ্রুত স্ক্যান', 'Quick scan')}</button><button class="btn btn-primary" id="cnew">${icon('plus', 'i-sm')} ${L('নতুন পণ্য', 'New product')}</button></div></div>
    <p class="muted sm">${L('এখানে শুধু নাম, বারকোড, ইউনিট, ক্যাটাগরি ও ছবি থাকে। দাম ও স্টক প্রতিটি দোকান নিজে বসায়।', 'Only name, barcode, unit, category and photo live here. Each shop sets its own price and stock.')}</p>
    <div class="card stack" style="gap:12px"><div class="search">${icon('search')}<input id="cq" class="input" placeholder="${L('নাম বা বারকোড', 'Name or barcode')}" autocomplete="off">${scanButton()}</div><div id="clist"></div><div id="cmore" class="center"></div></div></div>`.toString();

  const draw = () => {
    $('#csub', el).textContent = nf(st.total, 0) + ' ' + L('টি পণ্য', 'products');
    $('#clist', el).innerHTML = st.items.length ? html`<div class="list">${st.items.map((p) => html`<div class="list-item" data-edit="${p.id}" style="cursor:pointer">${thumb(p)}<div class="grow"><b class="truncate" style="display:block">${p.name}</b><span class="muted xs">${p.barcode} · ${unitName(p.unit)}${p.category ? ' · ' + p.category : ''}</span></div>${p.active ? '' : html`<span class="badge warn">${L('লুকানো', 'Hidden')}</span>`}</div>`)}</div>`.toString() : emptyState('box', L('কোনো পণ্য নেই', 'No products')).toString();
    $('#cmore', el).innerHTML = st.items.length < st.total ? `<button class="btn btn-outline" id="cmb">${L('আরও দেখান', 'Load more')}</button>` : '';
    const b = $('#cmb', el); if (b) b.onclick = () => load(true);
  };
  const load = async (more) => {
    const r = await rpc('cat_admin_list', { p_q: st.q || null, p_limit: PAGE, p_offset: more ? st.items.length : 0 });
    st.total = r.total; st.items = more ? st.items.concat(r.items) : r.items; draw();
  };
  const cats = async () => { try { st.cats = await rpc('cat_categories'); } catch (e) { st.cats = []; } };
  await Promise.all([load(false), cats()]); if (!ctx.alive()) return;

  const form = (p, keep) => {
    const c = p || { unit: 'piece', category: keep ? keep.category || '' : '', barcode: keep ? keep.barcode || '' : '' };
    const known = UNITS.some((u) => u[0] === c.unit);
    const m = openModal({ title: p ? L('ক্যাটালগ পণ্য সম্পাদনা', 'Edit catalog product') : L('নতুন ক্যাটালগ পণ্য', 'New catalog product'),
      body: html`<form id="mf" class="form-grid" novalidate>
        <div class="field full"><label>${L('বারকোড', 'Barcode')} *</label><div class="search" style="margin:0"><input class="input" id="mb" inputmode="numeric" autocomplete="off" maxlength="64" value="${c.barcode}">${scanButton()}</div><button type="button" class="btn btn-ghost btn-sm" id="mfind" style="margin-top:6px">${L('ইন্টারনেট থেকে নাম ও ছবি আনুন', 'Fetch name & photo online')}</button></div>
        <div class="field full"><label>${L('নাম', 'Name')} *</label><input class="input" id="mn" maxlength="120" value="${c.name || ''}"></div>
        <div class="field"><label>${L('একক (ইউনিট)', 'Unit')}</label><select class="select" id="mu">${UNITS.map((u) => html`<option value="${u[0]}" ${u[0] === c.unit ? 'selected' : ''}>${S.lang === 'bn' ? u[1] : u[2]}</option>`)}${known ? '' : html`<option value="${c.unit}" selected>${c.unit}</option>`}</select></div>
        <div class="field"><label>${L('ক্যাটাগরি', 'Category')}</label><input class="input" id="mc" maxlength="60" list="mcl" value="${c.category || ''}"><datalist id="mcl">${st.cats.map((x) => html`<option value="${x}">`)}</datalist></div>
        ${photoField(c.photo_url)}
        ${p ? html`<label class="row full" style="gap:8px"><input type="checkbox" id="ma" ${p.active ? 'checked' : ''}> ${L('দোকানদারদের দেখাবে', 'Visible to shops')}</label>` : ''}
        <div class="err-box hidden full" id="merr"></div></form>`,
      footer: html`${p ? html`<button class="btn btn-outline" id="mdel" style="color:var(--danger,#b3261e)">${L('মুছুন', 'Delete')}</button>` : ''}<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button>${p ? '' : html`<button class="btn btn-outline" id="mnext">${L('সংরক্ষণ ও পরের পণ্য', 'Save & next')}</button>`}<button class="btn btn-primary" id="msave">${L('সংরক্ষণ', 'Save')}</button>`,
      onMount: (mm) => {
        let file = null, cleared = false, auto = null;
        const find = async () => {
          const code = $('#mb', mm).value.trim(); const er = $('#merr', mm);
          if (code.length < 4) return;
          try {
            const r = await offLookup(code);
            if (!r) { toast(L('ডেটাবেসে পাওয়া যায়নি, হাতে লিখুন', 'Not in the database, type it in'), { type: 'err' }); return; }
            if (!$('#mn', mm).value.trim()) $('#mn', mm).value = r.name;
            if (!$('#mc', mm).value.trim()) $('#mc', mm).value = r.category;
            if (r.photo && !file) { auto = r.photo; $('#ph-prev', mm).innerHTML = ''; const im = document.createElement('img'); im.src = r.photo; $('#ph-prev', mm).appendChild(im); $('#ph-clear', mm).classList.remove('hidden'); cleared = false; }
            er.classList.add('hidden');
          } catch (e) { er.textContent = e.message; er.classList.remove('hidden'); }
        };
        $('#mfind', mm).onclick = find;
        bindScan(mm, (code) => { $('#mb', mm).value = code; $('#mn', mm).focus(); if (!p) find(); });
        $('#ph-file', mm).onchange = (e) => { file = e.target.files[0] || null; cleared = false; if (file) { $('#ph-prev', mm).innerHTML = ''; const im = document.createElement('img'); im.src = URL.createObjectURL(file); $('#ph-prev', mm).appendChild(im); $('#ph-clear', mm).classList.remove('hidden'); } };
        $('#ph-clear', mm).onclick = () => { file = null; auto = null; cleared = true; $('#ph-prev', mm).innerHTML = icon('camera').toString(); $('#ph-clear', mm).classList.add('hidden'); };
        const save = (btn, next) => busy(btn, async () => {
          const err = (t) => { const x = $('#merr', mm); x.textContent = t; x.classList.remove('hidden'); };
          try {
            const barcode = $('#mb', mm).value.trim(), name = $('#mn', mm).value.trim();
            if (barcode.length < 4) return err(L('বারকোড কমপক্ষে 4 অক্ষরের হতে হবে', 'Barcode needs at least 4 characters'));
            if (!name) return err(L('নাম লিখুন', 'Enter a name'));
            const photo = file ? await uploadCatalogPhoto(file) : (cleared ? null : auto || c.photo_url || null);
            const category = $('#mc', mm).value.trim();
            await rpc('cat_admin_save', { p_id: p ? p.id : null, p_barcode: barcode, p_name: name, p_unit: $('#mu', mm).value, p_category: category, p_photo: photo, p_active: p ? $('#ma', mm).checked : true });
            m.close(); toast(L('সংরক্ষণ হয়েছে', 'Saved'), { type: 'ok' });
            if (category && !st.cats.includes(category)) st.cats.push(category);
            await load(false);
            if (next) form(null, { category });
          } catch (e) { err(e.message); }
        });
        const dl = $('#mdel', mm); if (dl) dl.onclick = async () => {
          const r = await confirmBox({ title: L('ক্যাটালগ থেকে মুছবেন?', 'Delete from catalog?'), message: L('এটা স্থায়ীভাবে মুছবে। যে দোকানদাররা আগেই যোগ করেছে তাদের পণ্য ঠিক থাকবে।', 'This deletes it for good. Shops that already added it keep their copy.'), danger: true });
          if (!r.ok) return;
          try { await rpc('cat_admin_delete', { p_id: p.id }); m.close(); toast(L('মুছে গেছে', 'Deleted'), { type: 'ok' }); await load(false); } catch (e) { toast(e.message, { type: 'err' }); }
        };
        $('#msave', mm).onclick = (e) => save(e.currentTarget, false);
        const nx = $('#mnext', mm); if (nx) nx.onclick = (e) => save(e.currentTarget, true);
        $('#mf', mm).onsubmit = (e) => { e.preventDefault(); save($('#msave', mm), false); };
      } });
  };
  $('#cnew', el).onclick = () => form(null);
  $('#cquick', el).onclick = () => {
    const st2 = { added: 0, dup: 0, missing: [] };
    scanBarcode(async (code) => {
      if (!/^\d{4,64}$/.test(code)) return { ok: false, text: code + ' · ' + L('ভুল কোড', 'invalid code') };
      const ex = await rpc('cat_admin_list', { p_q: code, p_limit: 5, p_offset: 0 });
      if (ex.items.some((i) => i.barcode === code)) { st2.dup += 1; return { ok: true, text: code + ' · ' + L('আগে থেকেই আছে', 'already in catalog') }; }
      let r; try { r = await offLookup(code); } catch (e) { return { ok: false, text: code + ' · ' + e.message }; }
      if (!r) { if (!st2.missing.includes(code)) st2.missing.push(code); return { ok: false, text: code + ' · ' + L('ডেটাবেসে নেই', 'not in database') }; }
      await rpc('cat_admin_save', { p_id: null, p_barcode: code, p_name: r.name, p_unit: 'piece', p_category: r.category, p_photo: r.photo, p_active: true });
      st2.added += 1; return { ok: true, text: r.name };
    }, { continuous: true, onEnd: async () => {
      await Promise.all([load(false), cats()]);
      if (st2.added || st2.dup) toast(L(`${nf(st2.added, 0)} টি যোগ হয়েছে`, `${nf(st2.added, 0)} added`), { type: 'ok' });
      if (st2.missing.length) {
        const m = openModal({ title: L('ডেটাবেসে পাওয়া যায়নি', 'Not found online'), body: html`<p class="muted sm">${L('এগুলো হাতে নাম ও ছবি দিয়ে যোগ করুন:', 'Add these by hand with a name and photo:')}</p><div class="list">${st2.missing.map((c) => html`<div class="list-item"><b class="grow">${c}</b><button class="btn btn-outline btn-sm" data-addm="${c}">${L('যোগ করুন', 'Add')}</button></div>`)}</div>`, footer: html`<button class="btn btn-primary" data-close>${L('ঠিক আছে', 'OK')}</button>`,
          onMount: (mm) => { on(mm, 'click', '[data-addm]', (e, b) => { m.close(); form(null, { barcode: b.dataset.addm }); }); } });
      }
    } });
  };
  on(el, 'click', '[data-edit]', (e, b) => { const p = st.items.find((x) => x.id === b.dataset.edit); if (p) form(p); });
  $('#cq', el).oninput = debounce((e) => { st.q = e.target.value.trim(); load(false).catch((er) => toast(er.message, { type: 'err' })); }, 250);
  bindScan(el, (code) => { $('#cq', el).value = code; st.q = code; load(false); });
}

export async function renderPick(ctx) {
  const { el } = ctx; ctx.title(L('ক্যাটালগ থেকে পণ্য', 'Add from catalog'));
  const st = { q: '', cat: '', items: [], total: 0, cats: [], sel: new Map(), buy: false };
  let cats = [];
  try { cats = await rpc('cat_categories'); } catch (e) { /* */ }
  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('ক্যাটালগ থেকে যোগ করুন', 'Add from catalog')}</h1><div class="sub">${L('যে পণ্য আপনার দোকানে আছে শুধু সেগুলোর দাম (ও স্টক) লিখুন', 'Only fill the price (and stock) for what your shop sells')}</div></div></div>
    <div class="card stack" style="gap:12px"><div class="search">${icon('search')}<input id="pq" class="input" placeholder="${L('নাম বা বারকোড', 'Name or barcode')}" autocomplete="off">${scanButton()}</div>
      <div class="chips" id="pch"></div>
      <label class="row" style="gap:8px"><input type="checkbox" id="pbuy"> ${L('ক্রয়মূল্যও দেব', 'Also enter purchase price')}</label>
      <div id="plist"></div><div id="pmore" class="center"></div></div>
    <div class="card" id="pbar" style="position:sticky;bottom:72px;z-index:5"><div class="row between"><b id="pcnt"></b><button class="btn btn-primary" id="padd">${L('যোগ করুন', 'Add')}</button></div><div class="err-box hidden" id="perr" style="margin-top:8px"></div></div></div>`.toString();

  const chips = () => { $('#pch', el).innerHTML = [['', L('সব', 'All')], ...cats.map((c) => [c, c])].map(([v, t]) => `<button class="chip ${st.cat === v ? 'on' : ''}" data-cat="${esc(v)}">${esc(t)}</button>`).join(''); };
  const cnt = () => { const n = [...st.sel.values()].filter((v) => v.sell_price !== '' && v.sell_price != null).length; $('#pcnt', el).textContent = n ? n + ' ' + L('টি পণ্য যোগ হবে', 'products to add') : L('দাম লিখলে পণ্য বাছাই হবে', 'Enter a price to pick a product'); $('#padd', el).disabled = !n; };
  const row = (p) => { const v = st.sel.get(p.id) || {}; return html`<div class="list-item" data-row="${p.id}" style="align-items:flex-start;flex-wrap:wrap">${thumb(p)}<div class="grow" style="min-width:140px"><b style="display:block">${p.name}</b><span class="muted xs">${unitName(p.unit)}${p.category ? ' · ' + p.category : ''}</span></div>
    ${p.added ? html`<span class="badge ok">${L('আছে', 'Added')}</span>` : html`<div class="row" style="gap:6px;width:100%;margin-top:6px"><input class="input" data-f="sell_price" inputmode="decimal" placeholder="${L('দাম', 'Price')}" value="${v.sell_price ?? ''}" style="max-width:110px"><input class="input" data-f="stock" inputmode="decimal" placeholder="${L('স্টক', 'Stock')}" value="${v.stock ?? ''}" style="max-width:100px">${st.buy ? html`<input class="input" data-f="buy_price" inputmode="decimal" placeholder="${L('ক্রয়', 'Cost')}" value="${v.buy_price ?? ''}" style="max-width:100px">` : ''}</div>`}</div>`; };
  const draw = () => {
    $('#plist', el).innerHTML = st.items.length ? html`<div class="list">${st.items.map(row)}</div>`.toString() : emptyState('box', L('কোনো পণ্য পাওয়া যায়নি', 'Nothing found')).toString();
    $('#pmore', el).innerHTML = st.items.length < st.total ? `<button class="btn btn-outline" id="pmb">${L('আরও দেখান', 'Load more')}</button>` : '';
    const b = $('#pmb', el); if (b) b.onclick = () => load(true);
    cnt();
  };
  const load = async (more) => {
    try {
      const r = await rpc('cat_search', { p_shop: S.shop.id, p_q: st.q || null, p_cat: st.cat || null, p_limit: PAGE, p_offset: more ? st.items.length : 0 });
      st.total = r.total; st.items = more ? st.items.concat(r.items) : r.items; draw();
    } catch (e) { toast(e.message, { type: 'err' }); }
  };
  chips(); await load(false); if (!ctx.alive()) return;
  on(el, 'click', '[data-cat]', (e, b) => { st.cat = b.dataset.cat; chips(); load(false); });
  $('#pq', el).oninput = debounce((e) => { st.q = e.target.value.trim(); load(false); }, 250);
  bindScan(el, async (code) => { $('#pq', el).value = code; st.q = code; await load(false); const i = $('[data-f="sell_price"]', el); if (i) i.focus(); });
  $('#pbuy', el).onchange = (e) => { st.buy = e.target.checked; draw(); };
  on(el, 'input', '[data-f]', (e, inp) => { const id = inp.closest('[data-row]').dataset.row; const v = st.sel.get(id) || { id }; v[inp.dataset.f] = inp.value.trim(); st.sel.set(id, v); cnt(); });
  $('#padd', el).onclick = (ev) => busy(ev.currentTarget, async () => {
    const items = [...st.sel.values()].filter((v) => v.sell_price !== '' && v.sell_price != null).map((v) => ({ id: v.id, sell_price: toNum(v.sell_price), stock: toNum(v.stock), buy_price: toNum(v.buy_price) }));
    if (!items.length) return;
    try { const n = await rpc('cat_add', { p_shop: S.shop.id, p_items: items }); toast(L(`${nf(n, 0)} টি পণ্য যোগ হয়েছে`, `${nf(n, 0)} products added`), { type: 'ok' }); st.sel = new Map(); await load(false); }
    catch (e) { const x = $('#perr', el); x.textContent = e.message; x.classList.remove('hidden'); }
  });
}
