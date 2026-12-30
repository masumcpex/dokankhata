import { S, L, setLang, setTheme, applyBrand, inEnglish } from '../state.js';
import { html, icon, on, $, toast, busy, downloadCSV, openModal, money, confirmBox, fdate, esc } from '../ui.js';
import { run, rpc, fetchAll, uploadImage } from '../api.js';
import { refreshShop } from '../app.js';
import { custCodeDialog } from '../forms.js';
import { printDoc, pdTable, pdStats, pdHead, issueReport, stampText } from '../printdoc.js';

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
      <label class="check"><input type="checkbox" id="pe" ${s.allow_price_edit ? 'checked' : ''}> <span>${L('কর্মচারী বিক্রির সময় দাম বদলাতে ও ছাড় দিতে পারবে', 'Staff may change the selling price and give discounts while billing')}</span></label>
      <label class="check"><input type="checkbox" id="ns" ${s.allow_negative_stock ? 'checked' : ''}> <span>${L('স্টক শেষ হলেও বিক্রি করা যাবে', 'Allow selling even when stock is zero')}</span></label></section>
    <div class="err-box hidden" id="serr"></div><div><button class="btn btn-primary btn-lg" id="ssave" type="submit">${L('সংরক্ষণ করুন', 'Save changes')}</button></div></form>
    <section class="card stack"><h2>${L('ব্যাকআপ ও এক্সপোর্ট', 'Backup & export')}</h2><p class="muted sm">${L('আপনার সব হিসাব ক্লাউডে সংরক্ষিত থাকে। তবুও নিজের কাছে কপি রাখতে CSV (Excel-এ খোলে) নামিয়ে নিন। মাসে অন্তত একবার নেওয়া ভালো।', 'Your data lives in the cloud. Still, keep your own copy: download CSV files (open in Excel) at least once a month.')}</p>
      <div class="row wrap"><button class="btn btn-outline" id="xall">${icon('download', 'i-sm')} ${L('সব তথ্য ডাউনলোড (CSV)', 'Download everything (CSV)')}</button></div><div class="help" id="xmsg"></div></section>
    ${S.role === 'owner' ? html`<section class="card stack"><h2>${L('হিসাবের PDF ও ডেটা মুছুন', 'Accounts PDF and delete data')}</h2>
      <p class="muted sm">${L('এখানে সব টাকার হিসাব ও বাকি খাতার হিসাব একটি PDF-এ পাবেন। পণ্য বা স্টকের তালিকা এতে থাকে না। মুছে ফেলার আগে PDF রেখে দেওয়া ভালো।', 'Get all money records and credit-book records in one PDF. Product and stock lists are not included. Keep this PDF before deleting anything.')}</p>
      <div class="row wrap"><button class="btn btn-outline" id="apdf" type="button">${icon('download', 'i-sm')} ${L('সব হিসাবের PDF (A থেকে Z)', 'All accounts PDF (A to Z)')}</button><button class="btn btn-outline" id="rlist" type="button">${icon('shield', 'i-sm')} ${L('বের করা রিপোর্টের তালিকা', 'Issued reports')}</button></div><div class="help" id="apmsg"></div>
      <h3 style="margin-top:6px">${L('ডেটা মুছুন', 'Delete data')}</h3>
      <p class="muted sm">${L('প্রতিটি মোছার আগে শর্ত দেখাবে, আপনি রাজি না হলে কিছুই মুছবে না। মুছে ফেলা হিসাব ফেরত আনা যাবে না। কে কখন মুছল তার ইতিহাস অ্যাক্টিভিটি লগে থাকবে।', 'Before each deletion the terms are shown. Nothing is deleted unless you agree. Deleted records cannot be restored. The history of who deleted what stays in the Activity log.')}</p>
      <div class="stack" style="gap:8px">
        <button class="btn btn-outline text-danger" type="button" data-purge="today">${L('আজকের হিসাব মুছুন', 'Delete today’s records')}</button>
        <button class="btn btn-outline text-danger" type="button" data-purge="month">${L('এই মাসের হিসাব মুছুন', 'Delete this month’s records')}</button>
        <button class="btn btn-outline text-danger" type="button" data-purge="money">${L('সব টাকার হিসাব মুছুন (বিল, কেনাকাটা, খরচ)', 'Delete all money records (bills, purchases, expenses)')}</button>
        <button class="btn btn-outline text-danger" type="button" data-purge="book">${L('বুকের ডেটা মুছুন (বাকি ও জমার এন্ট্রি)', 'Delete credit-book data (credit and payment entries)')}</button>
        <button class="btn btn-danger" type="button" data-purge="everything">${L('সব ডেটা মুছুন (সব হিসাব)', 'Delete all data (everything)')}</button></div></section>` : ''}
    ${S.role === 'owner' || S.role === 'manager' ? html`<section class="card stack"><h2>${L('বাকির হিসাব মিলিয়ে দেখুন', 'Check credit accounts')}</h2><p class="muted sm">${L('প্রতিটি কাস্টমারের সংরক্ষিত বাকি, কেনাকাটা ও জমা এন্ট্রির যোগফলের সাথে মেলে কিনা দেখায়। এটা শুধু দেখে, কিছু বদলায় না।', 'Compares each customer’s stored due, purchases and paid against their entries. Read-only: it changes nothing.')}</p>
      <div><button class="btn btn-outline" id="audit" type="button">${icon('shield', 'i-sm')} ${L('পরীক্ষা করুন', 'Run check')}</button></div></section>` : ''}
    <section class="card stack"><h2>${L('আমার পছন্দ', 'My preferences')}</h2><div class="row wrap"><button class="btn btn-outline" id="pl">${icon('globe', 'i-sm')} ${S.lang === 'bn' ? 'English' : 'বাংলা'}</button><button class="btn btn-outline" id="pt">${icon(S.theme === 'dark' ? 'sun' : 'moon', 'i-sm')} ${S.theme === 'dark' ? L('লাইট মোড', 'Light mode') : L('ডার্ক মোড', 'Dark mode')}</button></div></section></div>`.toString();

  const auditBtn = $('#audit', el);
  if (auditBtn) auditBtn.onclick = async () => {
    auditBtn.disabled = true;
    try {
      const rows = await rpc('credit_audit', { p_shop: S.shop.id });
      const body = rows.length ? html`<p class="muted sm" style="margin-bottom:8px">${L('এই কাস্টমারদের সংরক্ষিত সংখ্যা আর এন্ট্রির যোগফল মেলেনি। কাস্টমারের প্রোফাইলে গিয়ে এন্ট্রি দেখুন (পুরোনো বাকি হলে “Opening” চাপুন)।', 'These customers’ stored numbers differ from their entries. Open the profile and review the entries (use “Opening” for carried-over dues).')}</p>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('নাম', 'Name')}</th><th class="r">${L('বাকি (সংরক্ষিত / এন্ট্রি)', 'Due (stored / entries)')}</th></tr></thead><tbody>${rows.map((r) => html`<tr class="tap" data-go="${r.id}"><td class="bold">${r.name}</td><td class="r num">${money(r.balance)} / ${money(r.calc_balance)}</td></tr>`)}</tbody></table></div>`
        : html`<p>${L('সব কাস্টমারের হিসাব মিলে গেছে।', 'All customer accounts match.')}</p>`;
      const m = openModal({ title: L('হিসাব পরীক্ষা', 'Accounts check'), body, footer: html`<button class="btn btn-ghost" data-close>${L('বন্ধ', 'Close')}</button>` });
      m.el.addEventListener('click', (e) => { const tr = e.target.closest('[data-go]'); if (tr) { m.close(); ctx.go('customer/' + tr.dataset.go); } });
    } catch (e) { toast(e.message, { type: 'err' }); }
    auditBtn.disabled = false;
  };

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
    const prefix = $('#ip', el).value.trim().toUpperCase(); if (!/^[A-Z0-9-]{1,8}$/.test(prefix)) return fail(L('বিল নম্বরের শুরুতে শুধু ইংরেজি অক্ষর/সংখ্যা (সর্বোচ্চ 8টি)', 'Invoice prefix: letters/digits only, up to 8'));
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
  if (S.role === 'owner') {
    $('#apdf', el).onclick = (e) => busy(e.currentTarget, () => allAccountsPdf((t) => { $('#apmsg', el).textContent = t; }));
    $('#rlist', el).onclick = () => reportList();
    on(el, 'click', '[data-purge]', (e, b) => purgeDialog(ctx, b.dataset.purge));
  }
}

const PURGE = () => ({
  today: { t: L('আজকের হিসাব মুছুন', 'Delete today’s records'), strong: false, rules: [
    L('আজকের সব বিল, কেনাকাটা ও খরচ মুছে যাবে।', 'All of today’s bills, purchases and expenses will be deleted.'),
    L('বাকিতে করা বিল মুছলে ওই কাস্টমারের বাকি নতুন করে ঠিক হবে।', 'If a credit bill is deleted, that customer’s due is recalculated.'),
    L('পণ্যের স্টকের সংখ্যা বদলাবে না। দরকার হলে নিজে ঠিক করতে হবে।', 'Product stock numbers do not change. Correct them yourself if needed.'),
    L('পণ্য, কাস্টমার, বুক ও সেটিংস মুছবে না।', 'Products, customers, books and settings are not deleted.'),
    L('মোছা হিসাব ফেরত আনা যাবে না।', 'Deleted records cannot be restored.')] },
  month: { t: L('এই মাসের হিসাব মুছুন', 'Delete this month’s records'), strong: false, rules: [
    L('এই মাসের সব বিল, কেনাকাটা ও খরচ মুছে যাবে।', 'All of this month’s bills, purchases and expenses will be deleted.'),
    L('বাকিতে করা বিল মুছলে ওই কাস্টমারের বাকি নতুন করে ঠিক হবে।', 'If a credit bill is deleted, that customer’s due is recalculated.'),
    L('পণ্যের স্টকের সংখ্যা বদলাবে না। দরকার হলে নিজে ঠিক করতে হবে।', 'Product stock numbers do not change. Correct them yourself if needed.'),
    L('পণ্য, কাস্টমার, বুক ও সেটিংস মুছবে না।', 'Products, customers, books and settings are not deleted.'),
    L('মোছা হিসাব ফেরত আনা যাবে না।', 'Deleted records cannot be restored.')] },
  money: { t: L('সব টাকার হিসাব মুছুন', 'Delete all money records'), strong: false, rules: [
    L('এ পর্যন্ত সব বিল, কেনাকাটা ও খরচ মুছে যাবে।', 'All bills, purchases and expenses to date will be deleted.'),
    L('বাকিতে করা বিলের বাকি কাস্টমারের খাতা থেকে বাদ যাবে। হাতে লেখা বাকি ও জমার এন্ট্রি থাকবে।', 'Dues from credit bills are removed from customers’ books. Manually entered credit and payment entries stay.'),
    L('বিল ও কেনাকাটার নম্বর আবার প্রথম থেকে শুরু হবে।', 'Bill and purchase numbering restarts from the beginning.'),
    L('পণ্যের স্টকের সংখ্যা বদলাবে না।', 'Product stock numbers do not change.'),
    L('মোছা হিসাব ফেরত আনা যাবে না।', 'Deleted records cannot be restored.')] },
  book: { t: L('বুকের ডেটা মুছুন', 'Delete credit-book data'), strong: true, rules: [
    L('সব কাস্টমারের হাতে লেখা বাকি, জমা ও পুরোনো বাকির এন্ট্রি মুছে যাবে।', 'All manually entered credit, payment and opening-balance entries of every customer will be deleted.'),
    L('বিলের সাথে যুক্ত বাকি থাকবে, কারণ সেটা বিলের অংশ।', 'Dues attached to bills stay, because they are part of the bill.'),
    L('কাস্টমারের বাকি, মোট কেনা ও মোট জমা নতুন করে হিসাব হবে।', 'Each customer’s due, total purchases and total paid are recalculated.'),
    L('কাস্টমার ও বুক নম্বর মুছবে না।', 'Customers and book numbers are not deleted.'),
    L('এটা সবচেয়ে গুরুত্বপূর্ণ খাতা। ফেরত আনা যাবে না।', 'This is your most important record. It cannot be restored.')] },
  everything: { t: L('সব ডেটা মুছুন', 'Delete all data'), strong: true, rules: [
    L('সব বিল, কেনাকাটা, খরচ এবং বুকের সব বাকি ও জমার এন্ট্রি মুছে যাবে।', 'All bills, purchases, expenses and every credit and payment entry in the books will be deleted.'),
    L('সব কাস্টমারের বাকি শূন্য হয়ে যাবে।', 'Every customer’s due becomes zero.'),
    L('বিল ও কেনাকাটার নম্বর আবার প্রথম থেকে শুরু হবে।', 'Bill and purchase numbering restarts from the beginning.'),
    L('পণ্য, স্টকের সংখ্যা, কাস্টমারের তালিকা, বুক, টিম ও সেটিংস মুছবে না।', 'Products, stock numbers, the customer list, books, team and settings are not deleted.'),
    L('এই কাজ ফেরত আনা যাবে না।', 'This cannot be undone.')] },
});

function purgeDialog(ctx, scope) {
  const sc = PURGE()[scope];
  const m = openModal({
    title: sc.t,
    body: html`<div class="stack" style="gap:12px">
      <b>${L('শর্তগুলো পড়ুন', 'Read the terms')}</b>
      <ul style="margin:0;padding-left:18px;display:grid;gap:6px">${sc.rules.map((r) => html`<li>${r}</li>`)}</ul>
      <label class="check"><input type="checkbox" id="pg-a"> <span>${L('আমি শর্তগুলো পড়েছি এবং রাজি আছি।', 'I have read the terms and I agree.')}</span></label>
      ${sc.strong ? html`<label class="check"><input type="checkbox" id="pg-b"> <span>${L('আমি আগে সব হিসাবের PDF ডাউনলোড করে রেখেছি।', 'I have already downloaded the all-accounts PDF.')}</span></label>
        <div><button class="btn btn-outline btn-sm" id="pg-pdf" type="button">${icon('download', 'i-sm')} ${L('এখনই PDF ডাউনলোড', 'Download the PDF now')}</button></div>
        <div class="field"><label>${L('নিশ্চিত করতে ইংরেজিতে DELETE লিখুন', 'Type DELETE to confirm')}</label><input class="input" id="pg-w" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="DELETE"></div>` : ''}
      <div class="err-box hidden" id="pg-err"></div></div>`,
    footer: html`<button class="btn btn-outline" data-close>${L('না, থাক', 'Cancel')}</button><button class="btn btn-danger" id="pg-go" type="button" disabled>${L('মুছে ফেলুন', 'Delete')}</button>`,
  });
  const q = (sel) => m.el.querySelector(sel);
  const go = q('#pg-go');
  const check = () => { go.disabled = !(q('#pg-a').checked && (!sc.strong || (q('#pg-b').checked && q('#pg-w').value.trim() === 'DELETE'))); };
  m.el.addEventListener('input', check);
  m.el.addEventListener('change', check);
  if (sc.strong) q('#pg-pdf').onclick = (e) => busy(e.currentTarget, () => allAccountsPdf(() => {}));
  go.onclick = () => busy(go, async () => {
    try {
      const r = await rpc('purge_data', { p_shop: S.shop.id, p_scope: scope, p_confirm: sc.strong ? 'DELETE' : null });
      m.close();
      toast(L(`মোছা হয়েছে: বিল ${r.sales}, কেনাকাটা ${r.purchases}, খরচ ${r.expenses}, বুক এন্ট্রি ${r.entries}`, `Deleted: bills ${r.sales}, purchases ${r.purchases}, expenses ${r.expenses}, book entries ${r.entries}`), { type: 'ok' });
      await refreshShop();
      ctx.rerender();
    } catch (err) {
      const x = q('#pg-err'); x.textContent = err.message; x.classList.remove('hidden');
    }
  });
}

async function allAccountsPdf(setMsg) {
  const sid = S.shop.id;
  try {
    setMsg(L('তথ্য আনা হচ্ছে...', 'Loading records...'));
    const pull = (t, cols, order) => fetchAll(() => S.sb.from(t).select(cols).eq('shop_id', sid).order(order).order('id'), 200000);
    const [sales, purchases, expenses, entries, custs, books] = await Promise.all([
      pull('sales', 'id,invoice_no,sale_date,sale_type,customer_id,total,paid,due,status', 'sale_date'),
      pull('purchases', 'id,invoice_no,purchase_date,supplier_name,total,paid,status', 'purchase_date'),
      pull('expenses', 'id,title,category,amount,expense_date,status', 'expense_date'),
      pull('credit_entries', 'id,customer_id,kind,amount,note,sale_id,entry_date,status,created_at', 'created_at'),
      pull('customers', 'id,name,phone,book_id,balance,total_purchase,total_paid,active', 'name'),
      pull('credit_books', 'id,number', 'number'),
    ]);
    const doc = inEnglish(() => {
      const live = (x) => x.status === 'active';
      const sum = (a, k) => a.filter(live).reduce((t, x) => t + Number(x[k] || 0), 0);
      const cn = Object.fromEntries(custs.map((c) => [c.id, c.name]));
      const bn = Object.fromEntries(books.map((b) => [b.id, b.number]));
      const inv = Object.fromEntries(sales.map((x) => [x.id, x.invoice_no]));
      const state = (x) => (live(x) ? '' : 'Cancelled');
      const cls = (x) => ({ _cls: live(x) ? '' : 'vd' });
      const none = '<p class="pd-note">No records</p>';
      const activeCusts = custs.filter((c) => c.active);
      const totalDue = activeCusts.reduce((t, c) => t + Number(c.balance || 0), 0);
      const stats = [
        { k: 'Total sales', v: money(sum(sales, 'total')), s: sales.filter(live).length + ' bills' },
        { k: 'Total purchases', v: money(sum(purchases, 'total')) },
        { k: 'Total expenses', v: money(sum(expenses, 'amount')) },
        { k: 'Current total due', v: money(totalDue), s: activeCusts.filter((c) => Number(c.balance) > 0).length + ' customers' },
      ];
      const kindName = (e) => (e.kind === 'opening' ? 'Opening balance' : e.kind === 'charge' ? (e.sale_id ? 'Bill ' + (inv[e.sale_id] || '') : 'Credit') : e.kind === 'payment' ? 'Payment received' : (e.kind === 'cash' ? 'Cash' : 'Online') + ' paid with bill ' + (inv[e.sale_id] || ''));
      const ledgers = activeCusts.concat(custs.filter((c) => !c.active)).map((c) => {
        const list = entries.filter((e) => e.customer_id === c.id);
        if (!list.length) return '';
        let bal = 0;
        const rows = list.map((e) => {
          const on = live(e);
          if (on) bal += e.kind === 'opening' || e.kind === 'charge' ? Number(e.amount) : e.kind === 'payment' ? -Number(e.amount) : 0;
          const side = e.kind === 'opening' || e.kind === 'charge';
          const pay = e.kind === 'payment';
          const detail = kindName(e) + ((e.kind === 'cash' || e.kind === 'online_qr') ? ' ' + money(e.amount) : '') + (e.note && !e.sale_id ? ' · ' + e.note : '') + (on ? '' : ' (cancelled)');
          return Object.assign([fdate(e.entry_date), detail, side ? money(e.amount) : '', pay ? money(e.amount) : '', on ? money(bal) : ''], { _cls: on ? '' : 'vd' });
        });
        return pdHead(c.name + (bn[c.book_id] ? ' · Book ' + bn[c.book_id] : '') + (c.active ? '' : ' · Removed customer'))
          + pdTable([{ h: 'Date' }, { h: 'Details' }, { h: 'Credit', r: 1 }, { h: 'Paid', r: 1 }, { h: 'Balance', r: 1, b: 1 }], rows);
      }).join('');
      const body = pdStats(stats)
        + pdHead('Sales and bills')
        + (sales.length ? pdTable([{ h: 'Date' }, { h: 'Invoice' }, { h: 'Customer' }, { h: 'Type' }, { h: 'Total', r: 1 }, { h: 'Paid', r: 1 }, { h: 'Due', r: 1 }, { h: 'Status' }],
          sales.map((x) => Object.assign([fdate(x.sale_date), x.invoice_no, x.customer_id ? (cn[x.customer_id] || '') : 'Walk-in', x.sale_type === 'credit' ? 'Credit' : 'Cash', money(x.total), money(x.paid), money(x.due), state(x)], cls(x))),
          { foot: ['', '', '', 'Total', money(sum(sales, 'total')), money(sum(sales, 'paid')), money(sum(sales, 'due')), ''] }) : none)
        + pdHead('Purchases')
        + (purchases.length ? pdTable([{ h: 'Date' }, { h: 'Invoice' }, { h: 'Supplier' }, { h: 'Total', r: 1 }, { h: 'Paid', r: 1 }, { h: 'Status' }],
          purchases.map((x) => Object.assign([fdate(x.purchase_date), x.invoice_no, x.supplier_name || '', money(x.total), money(x.paid), state(x)], cls(x))),
          { foot: ['', '', 'Total', money(sum(purchases, 'total')), money(sum(purchases, 'paid')), ''] }) : none)
        + pdHead('Expenses')
        + (expenses.length ? pdTable([{ h: 'Date' }, { h: 'Title' }, { h: 'Category' }, { h: 'Amount', r: 1 }, { h: 'Status' }],
          expenses.map((x) => Object.assign([fdate(x.expense_date), x.title, x.category || '', money(x.amount), state(x)], cls(x))),
          { foot: ['', '', 'Total', money(sum(expenses, 'amount')), ''] }) : none)
        + pdHead('Credit book: customers')
        + (activeCusts.length ? pdTable([{ h: 'Book' }, { h: 'Customer' }, { h: 'Phone' }, { h: 'Total purchases', r: 1 }, { h: 'Total paid', r: 1 }, { h: 'Current due', r: 1, b: 1 }],
          [...activeCusts].sort((a, b) => (bn[a.book_id] || 1e9) - (bn[b.book_id] || 1e9)).map((c) => [bn[c.book_id] || '', c.name, c.phone || '', money(c.total_purchase), money(c.total_paid), money(c.balance)]),
          { foot: ['', '', 'Total', money(activeCusts.reduce((t, c) => t + Number(c.total_purchase || 0), 0)), money(activeCusts.reduce((t, c) => t + Number(c.total_paid || 0), 0)), money(totalDue)] }) : none)
        + pdHead('Credit book: every entry')
        + (ledgers || none);
      return { stats, body };
    });
    const reg = await issueReport({ params: { p_shop: sid, p_kind: 'accounts', p_range: 'All records', p_rows: doc.stats.map((x) => [x.k, x.v, false]) } });
    inEnglish(() => printDoc({ reg, label: 'Accounts report', title: 'Complete Accounts Report', range: 'All records up to ' + fdate(new Date().toISOString()), party: 'Shop', partyName: S.shop.name, body: doc.body, id: 'ALL' }));
    setMsg('');
  } catch (err) { setMsg(err.message); }
}

export async function renderAccess(ctx) {
  const { el } = ctx; ctx.title(L('কাস্টমার অ্যাক্সেস', 'Customer access'));
  let q = '';
  const [custs, books, ov] = await Promise.all([
    fetchAll(() => S.sb.from('customers').select('id,name,phone,book_id').eq('shop_id', S.shop.id).eq('active', true).order('name')),
    fetchAll(() => S.sb.from('credit_books').select('id,number').eq('shop_id', S.shop.id)),
    rpc('cust_access_overview', { p_shop: S.shop.id }),
  ]);
  if (!ctx.alive()) return;
  const bn = Object.fromEntries(books.map((b) => [b.id, b.number])); const om = Object.fromEntries(ov.map((r) => [r.id, r]));
  const lab = { connected: L('সংযুক্ত', 'Connected'), pending: L('অপেক্ষমাণ', 'Pending'), revoked: L('বাতিল', 'Revoked'), unused: L('অব্যবহৃত', 'Unused'), used: L('ব্যবহৃত', 'Used'), expired: L('মেয়াদ শেষ', 'Expired') };
  const st = (r) => (r && r.link && r.link.status) || (r && r.invite ? 'pending' : null) || (r && r.code && r.code.status === 'unused' ? 'pending' : null);
  const draw = () => {
    const f = custs.filter((c) => !q || (c.name || '').toLowerCase().includes(q) || String(bn[c.book_id] || '') === q || (c.phone || '').includes(q));
    $('#al', el).innerHTML = f.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('কাস্টমার', 'Customer')}</th><th>${L('অবস্থা', 'Status')}</th><th>${L('কোড', 'Code')}</th><th></th></tr></thead><tbody>${f.map((c) => { const r = om[c.id]; return html`<tr><td>${bn[c.book_id] ? '#' + bn[c.book_id] + ' ' : ''}${c.name || ''}<div class="muted sm">${r && r.link && r.link.email ? r.link.email : r && r.invite ? r.invite.email : ''}</div></td><td>${lab[st(r)] || '-'}</td><td>${r && r.code ? (r.code.hint || '') + ' · ' + (lab[r.code.status] || r.code.status) : '-'}</td><td class="r"><button class="btn btn-sm btn-outline" data-gen="${c.id}">${L('কোড', 'Code')}</button> ${r && ((r.link && r.link.status === 'connected') || r.invite) ? html`<button class="btn btn-sm btn-ghost" data-rev="${c.id}">${L('বাতিল', 'Revoke')}</button>` : ''}</td></tr>`; })}</tbody></table></div>`.toString() : html`<p class="muted">${L('কাউকে পাওয়া যায়নি।', 'No customers found.')}</p>`.toString();
  };
  el.innerHTML = html`<div class="stack"><p class="muted sm">${L('কাস্টমার নিজের Gmail দিয়ে শুধু নিজের হিসাব দেখতে পারবে (দেখা ছাড়া কিছু করা যাবে না)। কোড ২৪ ঘণ্টা চলে, একবারই ব্যবহার করা যায়।', 'A customer sees only their own account with their Gmail (read-only). A code lasts 24 hours, one use.')}</p>
    <div class="search">${icon('search')}<input id="aq" class="input" placeholder="${L('বুক নম্বর বা নাম', 'Book no. or name')}" autocomplete="off"></div><div id="al"></div></div>`.toString();
  draw();
  $('#aq', el).oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
  on(el, 'click', '[data-gen]', (e, b) => { const c = custs.find((x) => x.id === b.dataset.gen); custCodeDialog(c, () => ctx.rerender()); });
  on(el, 'click', '[data-rev]', async (e, b) => {
    const r = await confirmBox({ title: L('অ্যাক্সেস বাতিল করবেন?', 'Revoke access?'), message: L('এই কাস্টমার আর নিজের হিসাব দেখতে পারবে না।', 'This customer will no longer see their account.') });
    if (!r.ok) return;
    try { await rpc('cust_revoke', { p_shop: S.shop.id, p_customer: b.dataset.rev }); toast(L('বাতিল হয়েছে', 'Revoked'), { type: 'ok' }); ctx.rerender(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
}

async function reportList() {
  const m = openModal({ title: L('বের করা রিপোর্টের তালিকা', 'Issued reports'), wide: true, body: html`<div id="rl-b" class="muted">${L('লোড হচ্ছে...', 'Loading...')}</div>` });
  const kinds = { statement: L('কাস্টমার স্টেটমেন্ট', 'Customer statement'), invoice: L('বিল', 'Invoice'), report: L('ব্যবসার রিপোর্ট', 'Business report'), accounts: L('সব হিসাব', 'All accounts') };
  const draw = async () => {
    const b = m.el.querySelector('#rl-b');
    try {
      const list = await rpc('report_list', { p_shop: S.shop.id, p_limit: 100 });
      b.innerHTML = list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${esc(L('আইডি', 'Report ID'))}</th><th>${esc(L('ধরন', 'Type'))}</th><th>${esc(L('সময়', 'Issued'))}</th><th></th></tr></thead><tbody>${list.map((x) => `<tr><td class="sm nowrap">${esc(x.code)}</td><td class="sm">${esc(kinds[x.kind] || x.kind)}${x.customer ? '<br><span class="muted xs">' + esc(x.customer) + '</span>' : ''}${x.ref ? '<br><span class="muted xs">' + esc(x.ref) + '</span>' : ''}</td><td class="sm">${esc(stampText(x.at, S.shop.timezone || 'Asia/Kuala_Lumpur'))}</td><td><button class="btn btn-sm ${x.status === 'valid' ? 'btn-danger' : 'btn-outline'}" data-rv="${esc(x.code)}" data-to="${x.status === 'valid' ? 1 : 0}" type="button">${esc(x.status === 'valid' ? L('বাতিল', 'Revoke') : L('আবার চালু', 'Restore'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="muted">${esc(L('এখনো কোনো রিপোর্ট বের হয়নি', 'No reports issued yet'))}</p>`;
    } catch (err) { b.textContent = err.message; }
  };
  m.el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-rv]');
    if (!t) return;
    t.disabled = true;
    try { await rpc('report_revoke', { p_shop: S.shop.id, p_code: t.dataset.rv, p_revoke: t.dataset.to === '1' }); await draw(); } catch (err) { toast(err.message); t.disabled = false; }
  });
  draw();
}
