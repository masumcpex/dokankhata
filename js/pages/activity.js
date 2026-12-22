import { S, L } from '../state.js';
import { html, raw, icon, money, fdatetime, todayStr, addDays, on, $, emptyState, openModal, avatar } from '../ui.js';
import { run, fetchAll } from '../api.js';

const ENT = () => ({ sales: L('বিল', 'Bill'), purchases: L('কেনাকাটা', 'Purchase'), products: L('পণ্য', 'Product'), customers: L('কাস্টমার', 'Customer'), credit_entries: L('বাকি/জমা', 'Credit entry'), expenses: L('খরচ', 'Expense'), shops: L('দোকান সেটিংস', 'Shop settings'), shop_members: L('টিম', 'Team'), stock_movements: L('স্টক', 'Stock'), categories: L('ক্যাটাগরি', 'Category'), suppliers: L('সাপ্লায়ার', 'Supplier'), credit_books: L('বাকি খাতা (বুক)', 'Credit book') });
const ACT = () => ({ insert: L('যোগ', 'Added'), update: L('পরিবর্তন', 'Changed'), delete: L('মুছেছে', 'Deleted') });
const SKIP = new Set(['id', 'shop_id', 'created_at', 'created_by', 'sale_seq', 'purchase_seq', 'portal_token', 'voided_at', 'voided_by']);

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('অ্যাক্টিভিটি লগ', 'Activity log'));
  const [members, custs] = await Promise.all([
    run(S.sb.from('shop_members').select('user_id,display_name,email').eq('shop_id', S.shop.id)),
    fetchAll(() => S.sb.from('customers').select('id,name').eq('shop_id', S.shop.id), 5000),
  ]);
  if (!ctx.alive()) return;
  const who = Object.fromEntries(members.map((m) => [m.user_id, m.display_name || m.email]));
  const cn = Object.fromEntries(custs.map((c) => [c.id, c.name]));
  const f = { ent: '', from: addDays(todayStr(), -6), to: todayStr() };
  const PAGE = 50; let shown = 0, acc = '', rowsAll = [];
  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('অ্যাক্টিভিটি লগ', 'Activity log')}</h1><div class="sub">${L('কে কখন কী যোগ, পরিবর্তন বা বাতিল করেছে — মোছা যায় না', 'Who added, changed or cancelled what, and when — cannot be erased')}</div></div></div>
    <div class="card"><div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="field"><label>${L('শুরু', 'From')}</label><input type="date" class="input" id="f-from" value="${f.from}"></div><div class="field"><label>${L('শেষ', 'To')}</label><input type="date" class="input" id="f-to" value="${f.to}"></div>
      <div class="field"><label>${L('ধরন', 'Type')}</label><select class="select" id="f-ent"><option value="">${L('সব', 'All')}</option>${Object.entries(ENT()).filter(([k]) => k !== 'stock_movements').map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div></div></div>
    <div class="card pad0" id="list"></div><div class="center" id="more"></div></div>`.toString();

  const summary = (a) => {
    const n = a.new_data || {}, o = a.old_data || {}, d = a.new_data || a.old_data || {};
    if (a.entity === 'sales') return a.action === 'update' && n.status === 'void' ? `${d.invoice_no} — ${L('বাতিল', 'cancelled')}: ${n.void_reason || ''}` : `${d.invoice_no} · ${money(d.total)}${d.customer_id && cn[d.customer_id] ? ' · ' + cn[d.customer_id] : ''}`;
    if (a.entity === 'purchases') return a.action === 'update' && n.status === 'void' ? `${d.invoice_no} — ${L('বাতিল', 'cancelled')}: ${n.void_reason || ''}` : `${d.invoice_no} · ${money(d.total)}`;
    if (a.entity === 'credit_entries') return `${cn[d.customer_id] || ''} · ${d.kind === 'charge' ? L('বাকি', 'Credit') : d.kind === 'cash' ? L('নগদ', 'Cash') : d.kind === 'online_qr' ? L('অনলাইন', 'Online') : L('জমা', 'Payment')} ${money(d.amount)}${a.action === 'update' && n.status === 'void' ? ' — ' + L('বাতিল', 'cancelled') : ''}`;
    if (a.entity === 'stock_movements') return `${n.reason} ${n.qty_change}`;
    if (a.entity === 'shop_members') return `${d.display_name || d.email || ''} · ${d.role}`;
    return d.name || d.title || d.email || '';
  };
  const changes = (a) => {
    if (a.action !== 'update' || !a.old_data || !a.new_data) return [];
    return Object.keys(a.new_data).filter((k) => !SKIP.has(k) && JSON.stringify(a.new_data[k]) !== JSON.stringify(a.old_data[k])).map((k) => [k, a.old_data[k], a.new_data[k]]);
  };
  const row = (a) => { const ch = changes(a); return html`<div class="list-item" style="padding:12px 16px;align-items:flex-start;margin:0">${avatar(who[a.user_id] || '?', null, 'xs')}
    <div class="grow"><div><b>${who[a.user_id] || L('সিস্টেম', 'System')}</b> <span class="badge ${a.action === 'delete' ? 'bad' : a.action === 'update' ? 'warn' : 'ok'}">${ACT()[a.action]}</span> <span class="badge">${ENT()[a.entity] || a.entity}</span></div>
      <div class="sm" style="margin-top:2px;overflow-wrap:anywhere">${summary(a)}</div>${ch.length ? html`<div class="muted xs" style="margin-top:4px;overflow-wrap:anywhere">${ch.map(([k, o, n]) => html`<span style="display:inline-block;margin-right:10px">${k}: <s>${o === null ? '∅' : String(o)}</s> → <b>${n === null ? '∅' : String(n)}</b></span>`)}</div>` : ''}</div>
    <span class="muted xs nowrap">${fdatetime(a.created_at)}</span></div>`; };
  const load = async (more = false) => {
    const box = $('#list', el);
    if (!more) { shown = 0; acc = ''; box.innerHTML = '<div class="loading"><div class="spinner"></div></div>'; }
    try {
      let q = S.sb.from('audit_logs').select('*', { count: 'exact' }).eq('shop_id', S.shop.id).neq('entity', 'stock_movements').gte('created_at', f.from + 'T00:00:00+06:00').lte('created_at', f.to + 'T23:59:59+06:00').order('created_at', { ascending: false });
      if (f.ent) q = q.eq('entity', f.ent);
      const { data, error, count } = await q.range(shown, shown + PAGE - 1); if (error) throw error;
      if (!ctx.alive()) return;
      shown += data.length; acc += html`${data.map(row)}`.toString();
      box.innerHTML = shown ? `<div class="list">${acc}</div>` : emptyState('list', L('এই সময়ে কোনো রেকর্ড নেই', 'No records in this period')).toString();
      $('#more', el).innerHTML = shown < (count || 0) ? html`<button class="btn btn-outline" id="more-btn">${L('আরও দেখুন', 'Load more')}</button>`.toString() : '';
    } catch (e) { box.innerHTML = html`<div class="err-box" style="margin:14px">${e.message || e}</div>`.toString(); }
  };
  $('#f-from', el).onchange = (e) => { f.from = e.target.value; load(); };
  $('#f-to', el).onchange = (e) => { f.to = e.target.value; load(); };
  $('#f-ent', el).onchange = (e) => { f.ent = e.target.value; load(); };
  on(el, 'click', '#more-btn', () => load(true));
  load();
}
