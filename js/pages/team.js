import { S, L, can, ROLE_LABEL } from '../state.js';
import { html, icon, on, $, toast, busy, emptyState, confirmBox, openModal, avatar, fdate } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('কর্মচারী ও অনুমতি', 'Team & permissions'));
  const load = async () => Promise.all([
    run(S.sb.from('shop_members').select('*').eq('shop_id', S.shop.id).order('created_at')),
    run(S.sb.from('shop_invites').select('*').eq('shop_id', S.shop.id).order('created_at')),
  ]);
  const [members, invites] = await load(); if (!ctx.alive()) return;
  const RL = ROLE_LABEL();
  const DESC = { manager: L('পণ্য, বাকি, কেনাকাটা, খরচ, রিপোর্ট ও বাতিল — সেটিংস ও টিম ছাড়া সব', 'Products, credit, purchases, expenses, reports and cancellations — everything except settings & team'), staff: L('বিক্রি, কেনাকাটা, স্টক আপডেট ও বাকি এন্ট্রি', 'Sales, purchases, stock updates and credit entries'), viewer: L('শুধু দেখতে পারবে (ক্রয়মূল্য ও লাভ ছাড়া)', 'View only (no cost prices or profit)') };
  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('কর্মচারী ও অনুমতি', 'Team & permissions')}</h1><div class="sub">${L('কে কী করতে পারবে তা আপনি ঠিক করুন', 'Decide who can do what')}</div></div><button class="btn btn-primary" id="inv">${icon('plus', 'i-sm')} ${L('নতুন সদস্য', 'Add member')}</button></div>
    <div class="card"><div class="list">${members.map((m) => html`<div class="list-item">${avatar(m.display_name || m.email, null, 'xs')}<div class="grow"><b class="truncate" style="display:block">${m.display_name || '—'}${m.user_id === S.user.id ? html` <span class="badge brand">${L('আপনি', 'You')}</span>` : ''}</b><span class="muted xs">${m.email || ''}</span></div>
      ${m.role === 'owner' ? html`<span class="badge brand">${RL.owner}</span>` : html`<select class="select" style="width:auto;min-height:36px" data-role="${m.user_id}">${['manager', 'staff', 'viewer'].filter((r) => r !== 'viewer' || m.role === 'viewer').map((r) => html`<option value="${r}" ${r === m.role ? 'selected' : ''}>${RL[r]}</option>`)}</select><button class="btn btn-ghost btn-sm btn-icon" data-rm="${m.user_id}" aria-label="${L('সরান', 'Remove')}">${icon('trash', 'i-sm')}</button>`}</div>`)}</div></div>
    ${invites.length ? html`<div class="card"><div class="card-head"><h2>${L('অপেক্ষমাণ আমন্ত্রণ', 'Pending invites')}</h2></div><div class="list">${invites.map((i) => html`<div class="list-item">${icon('mail')}<div class="grow"><b>${i.email}</b><div class="muted xs">${RL[i.role]} · ${L('এই ইমেইলে সাইন আপ/লগইন করলেই যুক্ত হবেন', 'They join when they sign in with this email')}</div></div><button class="btn btn-ghost btn-sm" data-cancel="${i.id}">${L('বাতিল', 'Cancel')}</button></div>`)}</div></div>` : ''}
    <div class="card"><div class="card-head"><h2>${L('ভূমিকা (Role) কী করতে পারে', 'What each role can do')}</h2></div><div class="list">${['manager', 'staff'].map((r) => html`<div class="list-item"><b style="min-width:110px">${RL[r]}</b><span class="muted sm">${DESC[r]}</span></div>`)}
      <div class="list-item"><b style="min-width:110px">${L('কাস্টমার', 'Customer')}</b><span class="muted sm">${L('কাস্টমারের Gmail দিন — সে লগইন করলে শুধু নিজের বুকের বিল, তারিখ ও মোট বাকি দেখবে', 'Give the customer’s Gmail — they see only their own book: bills, dates and total due')}</span></div></div></div></div>`.toString();

  $('#inv', el).onclick = async () => {
    let custs = [], bn = {};
    try { const [c, b] = await Promise.all([fetchAll(() => S.sb.from('customers').select('id,name,book_id').eq('shop_id', S.shop.id).eq('active', true).order('name')), fetchAll(() => S.sb.from('credit_books').select('id,number').eq('shop_id', S.shop.id))]); custs = c; bn = Object.fromEntries(b.map((x) => [x.id, x.number])); } catch (e) { }
    const m = openModal({ title: L('নতুন সদস্য যোগ করুন', 'Add a team member'), body: html`<div class="stack" style="gap:14px"><div class="field"><label>${L('ইমেইল (Gmail)', 'Email (Gmail)')}</label><input class="input" id="ie" type="email" inputmode="email" autocomplete="off"></div>
      <div class="field"><label>${L('ভূমিকা', 'Role')}</label><select class="select" id="ir"><option value="customer">${L('কাস্টমার', 'Customer')}</option><option value="staff">${RL.staff}</option><option value="manager">${RL.manager}</option></select></div>
      <div class="field" id="icw"><label>${L('কোন কাস্টমারের বুক', 'Which customer book')}</label><input class="input" id="icq" placeholder="${L('বুক নম্বর বা নাম', 'Book no. or name')}" autocomplete="off" style="margin-bottom:6px"><select class="select" id="ic" size="1"></select></div>
      <p class="muted sm" id="ihint"></p><div class="err-box hidden" id="ierr"></div></div>`,
      footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="is">${L('যোগ করুন', 'Add')}</button>`,
      onMount: (mm) => {
        const fill = () => { const q = $('#icq', mm).value.trim().toLowerCase(); const f = custs.filter((c) => !q || (c.name || '').toLowerCase().includes(q) || String(bn[c.book_id] || '') === q).slice(0, 60); $('#ic', mm).innerHTML = f.map((c) => `<option value="${c.id}">${bn[c.book_id] ? '#' + bn[c.book_id] + ' ' : ''}${String(c.name || '').replace(/[<>&"]/g, '')}</option>`).join(''); };
        const mode = () => { const cu = $('#ir', mm).value === 'customer'; $('#icw', mm).classList.toggle('hidden', !cu); $('#ihint', mm).textContent = cu ? L('এই Gmail দিয়ে লগইন করলে সে শুধু ওই বুকের বিল, তারিখ ও মোট বাকি দেখবে। আর কিছু দেখবে না।', 'Signing in with this Gmail shows only that book: bills, dates and total due.') : L('তিনি এই ইমেইল দিয়ে লগইন করলে আপনার দোকানে যুক্ত হয়ে যাবেন।', 'They join your shop when they sign in with this email.'); };
        fill(); mode(); $('#icq', mm).oninput = fill; $('#ir', mm).onchange = mode;
        $('#is', mm).onclick = (ev) => busy(ev.currentTarget, async () => { try {
          const cu = $('#ir', mm).value === 'customer';
          if (cu) {
            const cid = $('#ic', mm).value; if (!cid) throw new Error(L('কাস্টমার বাছুন', 'Pick a customer'));
            const r = await rpc('cust_invite_email', { p_shop: S.shop.id, p_customer: cid, p_email: $('#ie', mm).value });
            if (r === 'taken') throw new Error(L('এই বুক আগেই একজনের সাথে যুক্ত। আগে বাতিল করুন।', 'This book is already linked. Revoke it first.'));
            m.close(); toast(r === 'linked' ? L('যুক্ত হয়েছে', 'Linked') : L('সংরক্ষিত — সে লগইন করলে নিজের বুক দেখবে', 'Saved — they see their book once they sign in'), { type: 'ok' }); return;
          }
          const r = await rpc('invite_member', { p_shop: S.shop.id, p_email: $('#ie', mm).value, p_role: $('#ir', mm).value }); m.close(); toast(r === 'added' ? L('সদস্য যুক্ত হয়েছে', 'Member added') : L('আমন্ত্রণ পাঠানো হয়েছে (তিনি সাইন ইন করলে যুক্ত হবেন)', 'Invite saved — they join once they sign in'), { type: 'ok' }); ctx.rerender();
        } catch (e) { const x = $('#ierr', mm); x.textContent = e.message; x.classList.remove('hidden'); } }); } });
  };
  on(el, 'change', '[data-role]', async (e, s) => { try { await rpc('set_member_role', { p_shop: S.shop.id, p_user: s.dataset.role, p_role: s.value }); toast(L('ভূমিকা বদলানো হয়েছে', 'Role updated'), { type: 'ok' }); } catch (err) { toast(err.message, { type: 'err' }); ctx.rerender(); } });
  on(el, 'click', '[data-rm]', async (e, b) => { const r = await confirmBox({ title: L('সদস্যকে সরাবেন?', 'Remove this member?'), message: L('তিনি আর এই দোকানের তথ্য দেখতে পারবেন না।', 'They will lose access to this shop.'), danger: true, confirmText: L('সরান', 'Remove') }); if (!r.ok) return; try { await rpc('remove_member', { p_shop: S.shop.id, p_user: b.dataset.rm }); ctx.rerender(); } catch (err) { toast(err.message, { type: 'err' }); } });
  on(el, 'click', '[data-cancel]', async (e, b) => { try { await rpc('cancel_invite', { p_shop: S.shop.id, p_invite: b.dataset.cancel }); ctx.rerender(); } catch (err) { toast(err.message, { type: 'err' }); } });
}
