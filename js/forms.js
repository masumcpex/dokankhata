// Shared dialogs: customer form, customer picker, photo field
import { S, L, can } from './state.js';
import { toLatin, html, raw, icon, money, avatar, bookNo, openModal, toast, busy, on, $, debounce, emptyState, nf } from './ui.js';
import { run, uploadImage } from './api.js';

document.addEventListener('click', (e) => {
  const box = e.target.closest && e.target.closest('.photo-pick');
  if (!box) return;
  const inp = box.querySelector('#ph-file');
  if (!inp) return;
  if (e.target.closest('#ph-prev')) { inp.setAttribute('capture', 'environment'); inp.click(); }
  else if (e.target !== inp && e.target.closest('label')) inp.removeAttribute('capture');
}, true);

document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.id === 'ph-prev') { e.preventDefault(); e.target.click(); }
});

export const photoField = (current, name = L('ছবি', 'Photo')) => html`<div class="field full"><label>${name}</label><div class="photo-pick">
  <span class="avatar sm" id="ph-prev" role="button" tabindex="0" style="cursor:pointer" aria-label="${L('ক্যামেরায় ছবি তুলুন', 'Take a photo')}">${current ? html`<img src="${current}" alt="">` : icon('camera')}</span>
  <label class="btn btn-outline btn-sm" style="cursor:pointer">${icon('upload', 'i-sm')} ${L('ছবি বাছুন', 'Choose photo')}<input type="file" id="ph-file" accept="image/*" hidden></label>
  <button type="button" class="btn btn-ghost btn-sm ${current ? '' : 'hidden'}" id="ph-clear">${L('মুছুন', 'Remove')}</button></div></div>`;

// wires the photo field inside a root; returns async () => url|null (uploads if a new file was picked)
export function bindPhoto(root, current) {
  let file = null, cleared = false;
  const prev = $('#ph-prev', root), clr = $('#ph-clear', root);
  $('#ph-file', root).onchange = (e) => {
    file = e.target.files[0] || null; cleared = false;
    if (file) { prev.innerHTML = ''; const im = document.createElement('img'); im.src = URL.createObjectURL(file); prev.appendChild(im); clr.classList.remove('hidden'); }
  };
  clr.onclick = () => { file = null; cleared = true; prev.innerHTML = icon('camera').toString(); clr.classList.add('hidden'); };
  return async () => { if (file) return uploadImage(file); return cleared ? null : current || null; };
}

export function openCustomerForm({ customer, onSaved }) {
  const c = customer || {};
  const isNew = !c.id;
  const m = openModal({
    title: isNew ? L('নতুন বুক (বাকি খাতা)', 'New book (credit account)') : L('কাস্টমার সম্পাদনা', 'Edit customer'),
    body: html`<form id="cf" class="form-grid" novalidate>
      ${isNew ? html`<div class="info-box full">${L('বুক নম্বর নিজে থেকেই বসবে: সবচেয়ে ছোট খালি নম্বর।', 'The book number is assigned automatically: the smallest free number.')}</div>` : ''}
      <div class="field full"><label for="cn">${L('নাম', 'Name')} *</label><input id="cn" class="input" maxlength="100" value="${c.name || ''}" required></div>
      <div class="field full"><label for="cp">${L('মোবাইল নম্বর (ঐচ্ছিক)', 'Mobile (optional)')}</label><input id="cp" class="input" inputmode="tel" autocomplete="off" maxlength="20" value="${c.phone || ''}"></div>
      <div class="field"><label for="fn">${L('ফোরম্যানের নাম (ঐচ্ছিক)', 'Foreman name (optional)')}</label><input id="fn" class="input" maxlength="80" value="${c.foreman_name || ''}"></div>
      <div class="field"><label for="fp">${L('ফোরম্যানের নম্বর (ঐচ্ছিক)', 'Foreman mobile (optional)')}</label><input id="fp" class="input" inputmode="tel" autocomplete="off" maxlength="20" value="${c.foreman_phone || ''}"></div>
      ${photoField(c.photo_url)}<div class="err-box hidden full" id="cerr"></div></form>`,
    footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="csave">${isNew ? L('বুক তৈরি করুন', 'Create book') : L('সংরক্ষণ', 'Save')}</button>`,
    onMount: (el) => {
      const getPhoto = bindPhoto(el, c.photo_url);
      const cleanPhone = (v) => toLatin(v).replace(/[\s\-()]/g, '');
      const ok = (p) => /^\+?\d{7,15}$/.test(p);
      const save = (btn) => busy(btn, async () => {
        const name = $('#cn', el).value.trim();
        const fail = (t) => { const e = $('#cerr', el); e.textContent = t; e.classList.remove('hidden'); };
        if (!name) return fail(L('নাম লিখুন', 'Enter a name'));
        const phone = cleanPhone($('#cp', el).value);
        if (phone && !ok(phone)) return fail(L('সঠিক মোবাইল নম্বর লিখুন (যেমন 01X… বা +60…)', 'Enter a valid mobile number (e.g. 01X… or +60…)'));
        const fphone = cleanPhone($('#fp', el).value);
        if (fphone && !ok(fphone)) return fail(L('ফোরম্যানের নম্বর সঠিক নয়', 'The foreman number is not valid'));
        const fname = $('#fn', el).value.trim();
        try {
          const photo_url = await getPhoto();
          let saved;
          if (isNew) {
            const r = await rpc('create_book_customer', { p_shop: S.shop.id, p_name: name, p_phone: phone || null, p_foreman_name: fname || null, p_foreman_phone: fphone || null, p_photo: photo_url });
            saved = (await run(S.sb.from('customers').select('*').eq('id', r.id))).at(0) || { id: r.id, name, phone: phone || null };
            saved.book_number = r.book_number;
            m.close(); toast(L(`বুক ${nf(r.book_number, 0)} তৈরি হয়েছে`, `Book ${nf(r.book_number, 0)} created`), { type: 'ok' });
          } else {
            saved = (await run(S.sb.from('customers').update({ name, phone: phone || null, foreman_name: fname || null, foreman_phone: fphone || null, photo_url }).eq('id', c.id).select())).at(0);
            m.close(); toast(L('সংরক্ষণ হয়েছে', 'Saved'), { type: 'ok' });
          }
          onSaved && onSaved(saved);
        } catch (e) { fail(e.message); }
      });
      $('#csave', el).onclick = (e) => save(e.currentTarget);
      $('#cf', el).onsubmit = (e) => { e.preventDefault(); save($('#csave', el)); };
    },
  });
}

// Pick a customer (search by name / phone / book number). Resolves with the customer or null.
export function pickCustomer({ customers, books, onNew }) {
  return new Promise((resolve) => {
    let picked = false;
    const bk = Object.fromEntries(books.map((b) => [b.id, b.number]));
    const listHtml = (q) => {
      const s = toLatin(q.trim().toLowerCase());
      const num = /^\d{1,4}$/.test(s) ? String(Number(s)) : null;
      const byNum = num ? customers.filter((c) => c.active !== false && String(bk[c.book_id] || '') === num) : [];
      const rows = (byNum.length ? byNum : customers.filter((c) => c.active !== false && (!s || c.name.toLowerCase().includes(s) || (c.phone || '').includes(s)))).slice(0, 60);
      return rows.length ? html`<div class="list">${rows.map((c) => html`<div class="list-item tap" data-id="${c.id}">${avatar(c.name, c.photo_url, 'xs')}<div class="grow"><b class="truncate" style="display:block">${c.name}</b><span class="muted xs">${bk[c.book_id] ? bookNo(bk[c.book_id]) : ''} ${c.phone ? '· ' + c.phone : ''}</span></div><span class="${c.balance > 0 ? 'due' : 'muted'} sm">${money(c.balance)}</span></div>`)}</div>`
        : emptyState('users', L('কাস্টমার পাওয়া যায়নি', 'No customer found'));
    };
    const m = openModal({
      title: L('কাস্টমার বাছুন', 'Choose customer'),
      onClose: () => { if (!picked) resolve(null); },
      body: html`<div class="stack" style="gap:10px"><div class="search">${icon('search')}<input class="input" id="pq" placeholder="${L('নাম, মোবাইল বা বুক নম্বর', 'Name, mobile or book no.')}" autocomplete="off"></div><div id="pl">${listHtml('')}</div></div>`,
      footer: can('customerNew') ? html`<button class="btn btn-outline" id="pnew">${icon('plus', 'i-sm')} ${L('নতুন বুক', 'New book')}</button>` : null,
      onMount: (el) => {
        $('#pq', el).focus();
        $('#pq', el).oninput = debounce((e) => { $('#pl', el).innerHTML = listHtml(e.target.value).toString(); }, 120);
        on(el, 'click', '[data-id]', (e, t) => { picked = true; const c = customers.find((x) => x.id === t.dataset.id); m.close(); resolve(c); });
        const nb = $('#pnew', el);
        if (nb) nb.onclick = () => { picked = true; m.close(); onNew && onNew((c) => resolve(c)); };
      },
    });
  });
}

// ---- credit book entry dialogs (used by the credit list and the customer page) ----
import { toNum, todayStr, r2 } from './ui.js';
import { rpc } from './api.js';

function entryDialog({ kind, customer, onDone }) {
  const pay = kind === 'payment';
  const m = openModal({
    title: (pay ? L('টাকা জমা: ', 'Payment: ') : L('বাকি যোগ: ', 'Add credit: ')) + customer.name,
    body: html`<div class="stack" style="gap:14px"><div class="info-box row between"><span>${L('বর্তমান বাকি', 'Current due')}</span><b class="num">${money(customer.balance)}</b></div>
      <div class="field"><label>${L('টাকার পরিমাণ', 'Amount')} *</label><input class="input lg" id="ea" inputmode="decimal" placeholder="0" autocomplete="off"></div>
      ${pay && customer.balance > 0 ? html`<button class="btn btn-outline btn-sm" id="efull" style="align-self:flex-start">${L('পুরো বাকি: ', 'Full due: ')}${money(customer.balance)}</button>` : ''}
      <div class="form-grid"><div class="field"><label>${L('তারিখ', 'Date')}</label><input type="date" class="input" id="ed" value="${todayStr()}" max="${todayStr()}"></div>
        <div class="field"><label>${L('নোট (ঐচ্ছিক)', 'Note')}</label><input class="input" id="en" maxlength="200"></div></div>
      <div class="err-box hidden" id="eerr"></div></div>`,
    footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn ${pay ? 'btn-primary' : 'btn-accent'}" id="esave">${pay ? L('জমা নিন', 'Receive') : L('বাকি যোগ করুন', 'Add credit')}</button>`,
    onMount: (el) => {
      const full = $('#efull', el); if (full) full.onclick = () => { $('#ea', el).value = customer.balance; };
      const save = (btn) => busy(btn, async () => {
        const amount = r2(toNum($('#ea', el).value));
        const fail = (t) => { const e = $('#eerr', el); e.textContent = t; e.classList.remove('hidden'); };
        if (amount <= 0) return fail(L('টাকার পরিমাণ লিখুন', 'Enter an amount'));
        if (pay && amount > customer.balance) return fail(L('বাকির চেয়ে বেশি টাকা জমা নেওয়া যাবে না', 'Payment is more than the current due'));
        try {
          await rpc(pay ? 'add_credit_payment' : 'add_credit_charge', { p_shop: S.shop.id, p_customer: customer.id, p_amount: amount, p_note: $('#en', el).value.trim() || null, p_date: $('#ed', el).value || null });
          m.close(); toast(pay ? L('টাকা জমা হয়েছে', 'Payment received') : L('বাকি যোগ হয়েছে', 'Credit added'), { type: 'ok' }); onDone && onDone(pay ? -amount : amount);
        } catch (e) { fail(e.message); }
      });
      $('#esave', el).onclick = (e) => save(e.currentTarget);
      $('#ea', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') save($('#esave', el)); });
    },
  });
}
export const openPayment = (o) => entryDialog({ ...o, kind: 'payment' });
export const openCharge = (o) => entryDialog({ ...o, kind: 'charge' });

export async function custCodeDialog(c, then) {
  let r;
  try { r = await rpc('cust_create_code', { p_shop: S.shop.id, p_customer: c.id }); } catch (e) { return toast(e.message, { type: 'err' }); }
  const url = location.origin + location.pathname.replace(/[^/]*$/, '');
  const link = `${url}#/join?c=${r.code}`;
  const msg = L(`${S.shop.name}: আপনার হিসাব দেখতে এই লিংকে চাপুন, তারপর Google দিয়ে ঢুকুন (24 ঘণ্টা, একবার):\n${link}`, `${S.shop.name}: to see your account tap this link, then sign in with Google (24 hours, one use):\n${link}`);
  const m = openModal({ title: L('কাস্টমার Google কোড', 'Customer Google code'), body: html`<p class="muted sm">${L('এই কোড শুধু এখন একবার দেখা যায়। ২৪ ঘণ্টা চলবে, একবারই ব্যবহার করা যাবে। কাস্টমার নিজের Gmail দিয়ে ঢুকবে।', 'This code is shown only now. Valid for 24 hours, one use. The customer signs in with their own Gmail.')}</p>
    <div class="info-box" style="font-size:1.6rem;letter-spacing:.12em;text-align:center;font-weight:700;margin:12px 0">${r.code}</div>`,
    footer: html`<button class="btn btn-outline" id="cc1">${L('কপি', 'Copy')}</button><button class="btn btn-primary" id="cc2">WhatsApp</button>` });
  $('#cc1', m.el).onclick = async () => { try { await navigator.clipboard.writeText(msg); toast(L('কপি হয়েছে', 'Copied'), { type: 'ok' }); } catch (e) { toast(r.code); } };
  $('#cc2', m.el).onclick = () => window.open(`https://wa.me/${(c.phone || '').replace(/\D/g, '').replace(/^0/, '60')}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  if (then) then();
}
