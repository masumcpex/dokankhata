import { S, L, can, ROLE_LABEL } from '../state.js';
import { html, icon, on, $, toast, busy, emptyState, confirmBox, openModal, avatar, fdate } from '../ui.js';
import { run, rpc } from '../api.js';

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
      ${m.role === 'owner' ? html`<span class="badge brand">${RL.owner}</span>` : html`<select class="select" style="width:auto;min-height:36px" data-role="${m.user_id}">${['manager', 'staff', 'viewer'].map((r) => html`<option value="${r}" ${r === m.role ? 'selected' : ''}>${RL[r]}</option>`)}</select><button class="btn btn-ghost btn-sm btn-icon" data-rm="${m.user_id}" aria-label="${L('সরান', 'Remove')}">${icon('trash', 'i-sm')}</button>`}</div>`)}</div></div>
    ${invites.length ? html`<div class="card"><div class="card-head"><h2>${L('অপেক্ষমাণ আমন্ত্রণ', 'Pending invites')}</h2></div><div class="list">${invites.map((i) => html`<div class="list-item">${icon('mail')}<div class="grow"><b>${i.email}</b><div class="muted xs">${RL[i.role]} · ${L('এই ইমেইলে সাইন আপ/লগইন করলেই যুক্ত হবেন', 'They join when they sign in with this email')}</div></div><button class="btn btn-ghost btn-sm" data-cancel="${i.id}">${L('বাতিল', 'Cancel')}</button></div>`)}</div></div>` : ''}
    <div class="card"><div class="card-head"><h2>${L('ভূমিকা (Role) কী করতে পারে', 'What each role can do')}</h2></div><div class="list">${['manager', 'staff', 'viewer'].map((r) => html`<div class="list-item"><b style="min-width:110px">${RL[r]}</b><span class="muted sm">${DESC[r]}</span></div>`)}
      <div class="list-item"><b style="min-width:110px">${L('কাস্টমার', 'Customer')}</b><span class="muted sm">${L('লগইন লাগে না — কাস্টমারের পেজ থেকে ব্যক্তিগত লিংক দিন; সে শুধু নিজের হিসাব দেখবে', 'No login — share the private link from the customer’s page; they only see their own account')}</span></div></div></div></div>`.toString();

  $('#inv', el).onclick = () => {
    const m = openModal({ title: L('নতুন সদস্য যোগ করুন', 'Add a team member'), body: html`<div class="stack" style="gap:14px"><div class="field"><label>${L('ইমেইল', 'Email')}</label><input class="input" id="ie" type="email" inputmode="email" autocomplete="off"></div>
      <div class="field"><label>${L('ভূমিকা', 'Role')}</label><select class="select" id="ir"><option value="staff">${RL.staff}</option><option value="manager">${RL.manager}</option><option value="viewer">${RL.viewer}</option></select></div>
      <p class="muted sm">${L('তিনি এই ইমেইল দিয়ে সাইন আপ বা লগইন করলে (ইমেইল যাচাই করা থাকলে) আপনার দোকানে যুক্ত হয়ে যাবেন।', 'When they sign up or sign in with this (verified) email they are added to your shop.')}</p><div class="err-box hidden" id="ierr"></div></div>`,
      footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="is">${L('যোগ করুন', 'Add')}</button>`,
      onMount: (mm) => { $('#is', mm).onclick = (ev) => busy(ev.currentTarget, async () => { try { const r = await rpc('invite_member', { p_shop: S.shop.id, p_email: $('#ie', mm).value, p_role: $('#ir', mm).value }); m.close(); toast(r === 'added' ? L('সদস্য যুক্ত হয়েছে', 'Member added') : L('আমন্ত্রণ পাঠানো হয়েছে (তিনি সাইন ইন করলে যুক্ত হবেন)', 'Invite saved — they join once they sign in'), { type: 'ok' }); ctx.rerender(); } catch (e) { const x = $('#ierr', mm); x.textContent = e.message; x.classList.remove('hidden'); } }); } });
  };
  on(el, 'change', '[data-role]', async (e, s) => { try { await rpc('set_member_role', { p_shop: S.shop.id, p_user: s.dataset.role, p_role: s.value }); toast(L('ভূমিকা বদলানো হয়েছে', 'Role updated'), { type: 'ok' }); } catch (err) { toast(err.message, { type: 'err' }); ctx.rerender(); } });
  on(el, 'click', '[data-rm]', async (e, b) => { const r = await confirmBox({ title: L('সদস্যকে সরাবেন?', 'Remove this member?'), message: L('তিনি আর এই দোকানের তথ্য দেখতে পারবেন না।', 'They will lose access to this shop.'), danger: true, confirmText: L('সরান', 'Remove') }); if (!r.ok) return; try { await rpc('remove_member', { p_shop: S.shop.id, p_user: b.dataset.rm }); ctx.rerender(); } catch (err) { toast(err.message, { type: 'err' }); } });
  on(el, 'click', '[data-cancel]', async (e, b) => { try { await rpc('cancel_invite', { p_shop: S.shop.id, p_invite: b.dataset.cancel }); ctx.rerender(); } catch (err) { toast(err.message, { type: 'err' }); } });
}
