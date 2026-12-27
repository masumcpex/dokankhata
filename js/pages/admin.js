import { S, L } from '../state.js';
import { html, money, nf, fdate, fdatetime, emptyState, icon, on, $, toast, busy, openModal, confirmBox } from '../ui.js';
import { rpc } from '../api.js';

const statusBadge = (c) => ({
  active: html`<span class="badge ok">${L('চালু', 'Active')}</span>`,
  used: html`<span class="badge">${L('ব্যবহৃত', 'Used')}</span>`,
  expired: html`<span class="badge warn">${L('মেয়াদ শেষ', 'Expired')}</span>`,
  revoked: html`<span class="badge bad">${L('বাতিল', 'Revoked')}</span>`,
})[c.status];

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('সুপার অ্যাডমিন', 'Super Admin'));
  const [o, ac] = await Promise.all([rpc('admin_overview'), rpc('admin_access_overview')]); if (!ctx.alive()) return;
  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('প্ল্যাটফর্ম ওভারভিউ', 'Platform overview')}</h1><div class="sub">${L('শুধু সংখ্যা দেখা যায়, দোকানের ভেতরের ডাটা নয়', 'Counts only — shop data stays private')}</div></div></div>
    <div class="stats"><div class="card stat"><div class="label">${L('মোট দোকান', 'Shops')}</div><div class="value">${nf(o.shops.length, 0)}</div></div><div class="card stat"><div class="label">${L('মোট ব্যবহারকারী', 'Users')}</div><div class="value">${nf(o.users, 0)}</div></div></div>
    <div class="card stack" style="gap:14px"><div class="row between wrap"><div><h2 style="margin:0">${L('গোপন কোড', 'Access codes')}</h2><div class="muted sm">${L('কোড ছাড়া কেউ দোকান খুলতে পারবে না। প্রতিটি কোড একবারই চলে।', 'Nobody can open a shop without a code. Each code works once.')}</div></div><a class="btn btn-outline" href="#/mastercat">${L('পণ্য ক্যাটালগ', 'Product catalog')}</a> <button class="btn btn-primary" id="newcode">${icon('plus', 'i-sm')} ${L('নতুন কোড', 'New code')}</button></div>
      ${ac.codes.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('কোড', 'Code')}</th><th>${L('নোট / ইমেইল', 'Note / email')}</th><th>${L('অবস্থা', 'Status')}</th><th>${L('তৈরি', 'Created')}</th><th></th></tr></thead><tbody>${ac.codes.map((c) => html`<tr><td class="num bold nowrap" data-l="">••••-••••-${c.hint}</td><td data-l="">${c.note || '—'}<div class="muted xs">${c.used_email || c.email || ''}</div></td><td data-l="">${statusBadge(c)}${c.status === 'active' && c.expires_at ? html`<div class="muted xs">${L('মেয়াদ', 'Until')} ${fdate(c.expires_at)}</div>` : ''}</td><td class="sm" data-l="">${fdate(c.created_at)}</td><td class="r" data-l="">${c.status === 'active' ? html`<button class="btn btn-soft-danger btn-sm" data-revoke="${c.id}">${L('বাতিল', 'Revoke')}</button>` : ''}</td></tr>`)}</tbody></table></div>` : emptyState('key', L('এখনো কোনো কোড বানানো হয়নি', 'No codes yet'), L('"নতুন কোড" চেপে প্রথম কোড বানান', 'Tap "New code" to make the first one'))}</div>
    <div class="card pad0"><div style="padding:16px 16px 0"><h2 style="margin:0">${L('অনুমোদিত ব্যবহারকারী', 'Approved users')}</h2></div>${ac.users.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('ইমেইল', 'Email')}</th><th>${L('ধরন', 'Via')}</th><th class="r">${L('দোকান', 'Shops')}</th><th>${L('তারিখ', 'Date')}</th><th></th></tr></thead><tbody>${ac.users.map((u) => html`<tr><td class="bold" data-l="">${u.email}</td><td data-l=""><span class="badge ${u.via === 'code' ? 'brand' : ''}">${u.via === 'code' ? L('কোড', 'Code') : L('ইনভাইট', 'Invite')}</span></td><td class="r num" data-l="${L('দোকান', 'Shops')}">${nf(u.shops, 0)}</td><td class="sm" data-l="">${fdate(u.approved_at)}</td><td class="r" data-l="">${u.via === 'code' ? html`<button class="btn btn-outline btn-sm" data-toggle="${u.user_id}" data-allow="${u.can_create_shop ? '0' : '1'}">${u.can_create_shop ? L('নতুন দোকান বন্ধ করুন', 'Block new shops') : L('আবার চালু করুন', 'Allow again')}</button>` : ''}</td></tr>`)}</tbody></table></div>` : html`<div class="muted" style="padding:16px">${L('এখনো কেউ নেই', 'No one yet')}</div>`}</div>

    <div class="card pad0">${o.shops.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('দোকান', 'Shop')}</th><th>${L('তৈরি', 'Created')}</th><th class="r">${L('সদস্য', 'Members')}</th><th class="r">${L('কাস্টমার', 'Customers')}</th><th class="r">${L('বিল', 'Bills')}</th><th class="r">${L('বাকি', 'Dues')}</th></tr></thead><tbody>${o.shops.map((s) => html`<tr><td class="bold" data-l="">${s.name}<div class="muted xs">${s.phone || ''}</div></td><td class="sm" data-l="">${fdate(s.created_at)}</td><td class="r num" data-l="${L('সদস্য', 'Members')}">${nf(s.members, 0)}</td><td class="r num" data-l="${L('কাস্টমার', 'Customers')}">${nf(s.customers, 0)}</td><td class="r num" data-l="${L('বিল', 'Bills')}">${nf(s.sales, 0)}</td><td class="r num" data-l="${L('বাকি', 'Dues')}">${money(s.due)}</td></tr>`)}</tbody></table></div>` : emptyState('store', L('এখনো কোনো দোকান নেই', 'No shops yet'))}</div></div>`.toString();

  const reload = () => ctx.rerender();
  $('#newcode', el).onclick = () => {
    const m = openModal({ title: L('নতুন গোপন কোড', 'New access code'),
      body: html`<form id="cf" class="stack" style="gap:14px" novalidate>
        <div class="field"><label for="ce">${L('শুধু এই Gmail/ইমেইলের জন্য (ঐচ্ছিক)', 'Only for this email (optional)')}</label><input id="ce" type="email" class="input" inputmode="email" placeholder="name@gmail.com" autocomplete="off"></div>
        <div class="field"><label for="cn">${L('নোট (কার জন্য)', 'Note (who is it for)')}</label><input id="cn" class="input" maxlength="80" placeholder="${L('যেমন: সাইট 3 এর ক্যান্টিন', 'e.g. Site 3 canteen')}"></div>
        <div class="field"><label for="cd">${L('মেয়াদ', 'Valid for')}</label><select id="cd" class="select"><option value="1">${L('1 দিন', '1 day')}</option><option value="7" selected>${L('7 দিন', '7 days')}</option><option value="30">${L('30 দিন', '30 days')}</option><option value="0">${L('মেয়াদ নেই', 'No expiry')}</option></select></div>
        <div class="err-box hidden" id="cerr"></div></form>`,
      footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="cgo">${L('কোড বানান', 'Create code')}</button>`,
      onMount: (mel) => {
        const go = () => busy($('#cgo', mel), async () => {
          try {
            const code = await rpc('admin_create_code', { p_email: $('#ce', mel).value.trim() || null, p_note: $('#cn', mel).value.trim() || null, p_days: Number($('#cd', mel).value) });
            m.close(); showCode(code); reload();
          } catch (e) { const x = $('#cerr', mel); x.textContent = e.message; x.classList.remove('hidden'); }
        });
        $('#cgo', mel).onclick = go; $('#cf', mel).onsubmit = (e) => { e.preventDefault(); go(); };
      } });
  };
  function showCode(code) {
    const text = L(`CPEX Shop এ দোকান খোলার গোপন কোড: ${code}\nসাইট: ${location.origin}${location.pathname}`, `Your CPEX Shop access code: ${code}\nSite: ${location.origin}${location.pathname}`);
    openModal({ title: L('কোড তৈরি হয়েছে', 'Code created'),
      body: html`<div class="stack" style="gap:14px;text-align:center"><div class="muted sm">${L('এখনই কপি করুন। নিরাপত্তার জন্য পুরো কোড আর দেখানো হবে না।', 'Copy it now. For safety the full code is not shown again.')}</div>
        <div class="num" style="font-size:1.7rem;font-weight:700;letter-spacing:3px" id="thecode">${code}</div></div>`,
      footer: html`<button class="btn btn-outline" id="ccopy">${icon('copy', 'i-sm')} ${L('কপি', 'Copy')}</button><a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">${icon('share', 'i-sm')} ${L('WhatsApp এ পাঠান', 'Send on WhatsApp')}</a>`,
      onMount: (mel) => { $('#ccopy', mel).onclick = async () => { try { await navigator.clipboard.writeText(code); toast(L('কপি হয়েছে', 'Copied'), { type: 'ok' }); } catch (e) { /* */ } }; } });
  }
  on(el, 'click', '[data-revoke]', async (e, b) => {
    const r = await confirmBox({ title: L('কোডটি বাতিল করবেন?', 'Revoke this code?'), message: L('এই কোড দিয়ে আর কেউ ঢুকতে পারবে না।', 'Nobody will be able to use this code.'), danger: true, confirmText: L('বাতিল করুন', 'Revoke') });
    if (!r.ok) return;
    try { await rpc('admin_revoke_code', { p_id: b.dataset.revoke }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
  on(el, 'click', '[data-toggle]', async (e, b) => {
    try { await rpc('admin_set_user_access', { p_user: b.dataset.toggle, p_allowed: b.dataset.allow === '1' }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
}
