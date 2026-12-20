import { S, L, setLang, setTheme, applyBrand } from '../state.js';
import { html, icon, on, $, toast, busy, downloadCSV } from '../ui.js';
import { run, fetchAll, uploadImage } from '../api.js';
import { refreshShop } from '../app.js';

const PRESETS = [['#14604A', 'Forest'], ['#0E6F73', 'Teal'], ['#A8412C', 'Brick'], ['#8A5A0B', 'Ochre'], ['#5D6B1E', 'Olive'], ['#2B3330', 'Charcoal']];

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('সেটিংস', 'Settings'));
  const s = S.shop; const d = { color: s.brand_color, logo: s.logo_url, cover: s.cover_url };
  const imgField = (id, label, url) => html`<div class="field"><label>${label}</label><div class="photo-pick"><span class="avatar sm" id="${id}-prev">${url ? html`<img src="${url}" alt="">` : icon('camera')}</span><label class="btn btn-outline btn-sm" style="cursor:pointer">${icon('upload', 'i-sm')} ${L('ছবি বাছুন', 'Choose')}<input type="file" id="${id}" accept="image/*" hidden></label><button type="button" class="btn btn-ghost btn-sm ${url ? '' : 'hidden'}" id="${id}-clr">${L('মুছুন', 'Remove')}</button></div></div>`;
  el.innerHTML = html`<div class="stack" style="max-width:820px"><div class="page-head"><div><h1>${L('সেটিংস', 'Settings')}</h1><div class="sub">${L('আপনার দোকানের নাম, ছবি, রং ও নিয়ম', 'Your shop’s name, pictures, colour and rules')}</div></div></div>
    <form id="sf" class="stack" novalidate>
    <section class="card stack"><h2>${L('দোকানের পরিচয়', 'Shop profile')}</h2><div class="form-grid">
      <div class="field full"><label>${L('দোকানের নাম', 'Shop name')} *</label><input class="input" id="sn" maxlength="80" value="${s.name}"></div>
      <div class="field"><label>${L('মোবাইল', 'Phone')}</label><input class="input" id="sp" inputmode="tel" value="${s.phone || ''}"></div><div class="field"><label>${L('ঠিকানা', 'Address')}</label><input class="input" id="sa" maxlength="160" value="${s.address || ''}"></div>
      ${imgField('logo', L('লোগো / প্রোফাইল ছবি', 'Logo / profile picture'), s.logo_url)}${imgField('cover', L('কভার ছবি', 'Cover picture'), s.cover_url)}</div></section>
    <section class="card stack"><h2>${L('ড্যাশবোর্ডের রং', 'Dashboard colour')}</h2><div class="swatches" id="sw">${PRESETS.map(([c, n]) => html`<button type="button" class="swatch ${c.toLowerCase() === d.color.toLowerCase() ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="${n}"></button>`)}<label class="swatch" style="background:conic-gradient(#14604a,#8a5a0b,#a8412c,#5d6b1e,#0e6f73,#14604a);position:relative;overflow:hidden" title="${L('নিজের পছন্দের রং', 'Custom colour')}"><input type="color" id="cc" value="${d.color}" style="opacity:0;position:absolute;inset:0;width:100%;height:100%;cursor:pointer"></label></div>
      <p class="help">${L('বাটন, মেনু ও চার্টে এই রং দেখা যাবে। লেখা যেন পড়া যায়, সেটা নিজে থেকেই ঠিক হয়।', 'Used for buttons, menu and charts. Text contrast is adjusted automatically.')}</p></section>
    <section class="card stack"><h2>${L('বিল ও বিক্রির নিয়ম', 'Billing & sales rules')}</h2><div class="form-grid">
      <div class="field"><label>${L('বিল নম্বরের শুরু (যেমন INV)', 'Invoice prefix (e.g. INV)')}</label><input class="input" id="ip" maxlength="8" value="${s.invoice_prefix}"></div><div class="field full"><label>${L('বিলের নিচের লেখা', 'Invoice footer text')}</label><input class="input" id="if" maxlength="160" value="${s.invoice_footer || ''}" placeholder="${L('ধন্যবাদ, আবার আসবেন', 'Thank you, visit again')}"></div></div>
      <label class="check"><input type="checkbox" id="pe" ${s.allow_price_edit ? 'checked' : ''}> <span>${L('কর্মচারী বিক্রির সময় দাম বদলাতে পারবে', 'Staff may change the selling price while billing')}</span></label>
      <label class="check"><input type="checkbox" id="ns" ${s.allow_negative_stock ? 'checked' : ''}> <span>${L('স্টক শেষ হলেও বিক্রি করা যাবে', 'Allow selling even when stock is zero')}</span></label></section>
    <div class="err-box hidden" id="serr"></div><div><button class="btn btn-primary btn-lg" id="ssave" type="submit">${L('সংরক্ষণ করুন', 'Save changes')}</button></div></form>
    <section class="card stack"><h2>${L('ব্যাকআপ ও এক্সপোর্ট', 'Backup & export')}</h2><p class="muted sm">${L('আপনার সব হিসাব ক্লাউডে সংরক্ষিত থাকে। তবুও নিজের কাছে কপি রাখতে CSV (Excel-এ খোলে) নামিয়ে নিন। মাসে অন্তত একবার নেওয়া ভালো।', 'Your data lives in the cloud. Still, keep your own copy: download CSV files (open in Excel) at least once a month.')}</p>
      <div class="row wrap"><button class="btn btn-outline" id="xall">${icon('download', 'i-sm')} ${L('সব তথ্য ডাউনলোড (CSV)', 'Download everything (CSV)')}</button></div><div class="help" id="xmsg"></div></section>
    <section class="card stack"><h2>${L('আমার পছন্দ', 'My preferences')}</h2><div class="row wrap"><button class="btn btn-outline" id="pl">${icon('globe', 'i-sm')} ${S.lang === 'bn' ? 'English' : 'বাংলা'}</button><button class="btn btn-outline" id="pt">${icon(S.theme === 'dark' ? 'sun' : 'moon', 'i-sm')} ${S.theme === 'dark' ? L('লাইট মোড', 'Light mode') : L('ডার্ক মোড', 'Dark mode')}</button></div></section></div>`.toString();

  const files = {};
  const bindImg = (id, key) => {
    $('#' + id, el).onchange = (e) => { const f = e.target.files[0]; if (!f) return; files[key] = f; const p = $('#' + id + '-prev', el); p.innerHTML = ''; const im = document.createElement('img'); im.src = URL.createObjectURL(f); p.appendChild(im); $('#' + id + '-clr', el).classList.remove('hidden'); };
    $('#' + id + '-clr', el).onclick = (e) => { files[key] = null; d[key] = null; $('#' + id + '-prev', el).innerHTML = icon('camera').toString(); e.currentTarget.classList.add('hidden'); };
  };
  bindImg('logo', 'logo'); bindImg('cover', 'cover');
  const pick = (c) => { d.color = c; applyBrand(c); document.querySelectorAll('#sw .swatch[data-c]').forEach((b) => b.classList.toggle('on', b.dataset.c.toLowerCase() === c.toLowerCase())); };
  on(el, 'click', '#sw [data-c]', (e, b) => pick(b.dataset.c));
  $('#cc', el).oninput = (e) => pick(e.target.value);
  $('#sf', el).onsubmit = async (e) => {
    e.preventDefault();
    const fail = (t) => { const x = $('#serr', el); x.textContent = t; x.classList.remove('hidden'); };
    const name = $('#sn', el).value.trim(); if (name.length < 2) return fail(L('দোকানের নাম লিখুন', 'Enter the shop name'));
    const prefix = $('#ip', el).value.trim().toUpperCase(); if (!/^[A-Z0-9-]{1,8}$/.test(prefix)) return fail(L('বিল নম্বরের শুরুতে শুধু ইংরেজি অক্ষর/সংখ্যা (সর্বোচ্চ ৮টি)', 'Invoice prefix: letters/digits only, up to 8'));
    await busy($('#ssave', el), async () => {
      try {
        const logo_url = files.logo ? await uploadImage(files.logo, 400) : d.logo;
        const cover_url = files.cover ? await uploadImage(files.cover, 1400) : d.cover;
        await run(S.sb.from('shops').update({ name, phone: $('#sp', el).value.trim() || null, address: $('#sa', el).value.trim() || null, logo_url, cover_url, brand_color: d.color, invoice_prefix: prefix, invoice_footer: $('#if', el).value.trim() || null, allow_price_edit: $('#pe', el).checked, allow_negative_stock: $('#ns', el).checked }).eq('id', S.shop.id));
        await refreshShop(); toast(L('সেটিংস সংরক্ষণ হয়েছে', 'Settings saved'), { type: 'ok' }); ctx.rerender();
      } catch (err) { fail(err.message); }
    });
  };
  $('#pl', el).onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); refreshShop().then(() => ctx.rerender()); };
  $('#pt', el).onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); refreshShop().then(() => ctx.rerender()); };
  $('#xall', el).onclick = (e) => busy(e.currentTarget, async () => {
    const msg = $('#xmsg', el); const id = S.shop.id;
    try {
      const T = [
        ['products', ['name', 'unit', 'buy_price', 'sell_price', 'stock', 'min_stock', 'active']], ['customers', ['name', 'phone', 'occupation', 'address', 'balance', 'total_purchase', 'total_paid', 'active']],
        ['sales', ['invoice_no', 'sale_date', 'sale_type', 'customer_id', 'subtotal', 'discount', 'total', 'paid', 'due', 'status', 'void_reason', 'created_at']], ['sale_items', ['sale_id', 'name', 'unit', 'qty', 'unit_price', 'unit_cost', 'line_total']],
        ['purchases', ['invoice_no', 'purchase_date', 'supplier_name', 'total', 'paid', 'status', 'created_at']], ['purchase_items', ['purchase_id', 'name', 'unit', 'qty', 'unit_cost', 'line_total']],
        ['credit_entries', ['customer_id', 'kind', 'amount', 'note', 'entry_date', 'status', 'created_at']], ['expenses', ['title', 'category', 'amount', 'expense_date', 'status', 'note']], ['stock_movements', ['product_id', 'qty_change', 'stock_after', 'reason', 'note', 'created_at']],
      ];
      for (const [t, cols] of T) { msg.textContent = L('ডাউনলোড হচ্ছে: ', 'Downloading: ') + t; const rows = await fetchAll(() => S.sb.from(t).select('*').eq('shop_id', id).order('id', { ascending: true }), 50000); downloadCSV(`${S.shop.name}-${t}.csv`, [cols, ...rows.map((r) => cols.map((c) => r[c]))]); await new Promise((r) => setTimeout(r, 350)); }
      msg.textContent = L('সব ফাইল ডাউনলোড হয়েছে', 'All files downloaded');
    } catch (err) { msg.textContent = err.message; }
  });
}
