import { S, L } from '../state.js';
import { html, money, nf, fdate, emptyState } from '../ui.js';
import { rpc } from '../api.js';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('সুপার অ্যাডমিন', 'Super Admin'));
  const o = await rpc('admin_overview'); if (!ctx.alive()) return;
  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('প্ল্যাটফর্ম ওভারভিউ', 'Platform overview')}</h1><div class="sub">${L('শুধু সংখ্যা দেখা যায়, দোকানের ভেতরের ডাটা নয়', 'Counts only — shop data stays private')}</div></div></div>
    <div class="stats"><div class="card stat"><div class="label">${L('মোট দোকান', 'Shops')}</div><div class="value">${nf(o.shops.length, 0)}</div></div><div class="card stat"><div class="label">${L('মোট ব্যবহারকারী', 'Users')}</div><div class="value">${nf(o.users, 0)}</div></div></div>
    <div class="card pad0">${o.shops.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('দোকান', 'Shop')}</th><th>${L('তৈরি', 'Created')}</th><th class="r">${L('সদস্য', 'Members')}</th><th class="r">${L('কাস্টমার', 'Customers')}</th><th class="r">${L('বিল', 'Bills')}</th><th class="r">${L('বাকি', 'Dues')}</th></tr></thead><tbody>${o.shops.map((s) => html`<tr><td class="bold" data-l="">${s.name}<div class="muted xs">${s.phone || ''}</div></td><td class="sm" data-l="">${fdate(s.created_at)}</td><td class="r num" data-l="${L('সদস্য', 'Members')}">${nf(s.members, 0)}</td><td class="r num" data-l="${L('কাস্টমার', 'Customers')}">${nf(s.customers, 0)}</td><td class="r num" data-l="${L('বিল', 'Bills')}">${nf(s.sales, 0)}</td><td class="r num" data-l="${L('বাকি', 'Dues')}">${money(s.due)}</td></tr>`)}</tbody></table></div>` : emptyState('store', L('এখনো কোনো দোকান নেই', 'No shops yet'))}</div></div>`.toString();
}
