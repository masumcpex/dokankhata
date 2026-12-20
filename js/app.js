// App boot, authentication, shell (sidebar / top bar / bottom bar) and router
import { S, L, setLang, setTheme, applyBrand, can, ROLE_LABEL } from './state.js';
import { html, raw, icon, $, $$, on, toast, openModal, busy, avatar, loadingBox, emptyState } from './ui.js';
import { CONFIG } from './config.js';
import { isConfigured, initClient, run, rpc, explain } from './api.js';

const root = document.getElementById('app');

// ------------------------------------------------------------------ boot ----
async function boot() {
  setLang(S.lang); setTheme(S.theme);
  if (!isConfigured()) return renderSetup();
  root.innerHTML = loadingBox().toString();
  try { await initClient(); } catch (e) { root.innerHTML = html`<div class="center-screen"><div class="err-box">${L('সার্ভারের সাথে যুক্ত হওয়া যায়নি। ইন্টারনেট দেখুন।', 'Could not reach the server. Check your internet.')}</div></div>`.toString(); return; }
  S.sb.auth.onAuthStateChange((ev, sess) => {
    if (ev === 'PASSWORD_RECOVERY') return renderNewPassword();
    if (ev === 'SIGNED_OUT') { S.user = null; S.shop = null; S.shops = []; renderAuth(); }
    else if (ev === 'SIGNED_IN' && sess && (!S.user || S.user.id !== sess.user.id)) setTimeout(() => start(sess.user), 0);
  });
  const { data } = await S.sb.auth.getSession();
  if (data && data.session) await start(data.session.user); else renderAuth();
}

async function start(user) {
  S.user = user;
  root.innerHTML = loadingBox().toString();
  try {
    await S.sb.rpc('claim_invites');
    await loadShops();
    const a = await S.sb.rpc('is_platform_admin');
    S.isAdmin = a.data === true;
  } catch (e) { toast(explain(e), { type: 'err' }); }
  if (!S.shops.length && !S.isAdmin) return renderOnboarding(true);
  const saved = localStorage.getItem('dk_shop');
  const pick = S.shops.find((s) => s.id === saved) || S.shops[0];
  if (pick) setShop(pick);
  renderShell();
  if (!location.hash || (!S.shop && !location.hash.startsWith('#/admin'))) location.hash = S.shop ? '#/dashboard' : '#/admin';
  route();
}

async function loadShops() {
  const rows = await run(S.sb.from('shop_members').select('role, display_name, shops(*)').eq('user_id', S.user.id));
  S.shops = rows.filter((r) => r.shops).map((r) => ({ ...r.shops, role: r.role, my_name: r.display_name }));
}
function setShop(shop) {
  S.shop = shop; S.role = shop.role;
  localStorage.setItem('dk_shop', shop.id);
  applyBrand(shop.brand_color);
}
export async function refreshShop() {
  await loadShops();
  const cur = S.shops.find((s) => s.id === S.shop.id);
  if (cur) setShop(cur);
  renderShell();
}

// ----------------------------------------------------------- auth screens ----
const brandMark = () => html`<div class="row" style="gap:12px"><span class="logo" style="width:42px;height:42px;border-radius:11px;background:var(--brand);color:var(--brand-ink);display:grid;place-items:center;font-weight:700;font-size:1.2rem">দ</span><b style="font-size:1.25rem;color:inherit">${CONFIG.APP_NAME}</b></div>`;

function renderSetup() {
  root.innerHTML = html`<div class="center-screen"><div class="card stack" style="max-width:560px">
    ${brandMark()}
    <h1>${L('শুরু করার আগে একটি ধাপ বাকি', 'One step before you start')}</h1>
    <p>${L('এই ওয়েবসাইট আপনার Supabase ডাটাবেসের সাথে যুক্ত হবে। ', 'This site connects to your Supabase database. ')}<b>js/config.js</b> ${L('ফাইলে দুটি তথ্য বসান:', 'needs two values:')}</p>
    <ol style="margin:0;padding-left:20px;display:grid;gap:6px"><li><code>SUPABASE_URL</code></li><li><code>SUPABASE_ANON_KEY</code></li></ol>
    <p class="muted sm">${L('বিস্তারিত ধাপ README.md ফাইলে বাংলায় লেখা আছে।', 'Step-by-step help is in README.md.')}</p></div></div>`.toString();
}

function authShell(inner) {
  root.innerHTML = html`<div class="auth">
    <section class="auth-art"><div>${brandMark()}<h2>${L('দোকানের বিক্রি, স্টক আর বাকি খাতা এক জায়গায়', 'Sales, stock and credit book in one place')}</h2>
      <ul><li>${icon('check')}<span>${L('প্রতিদিনের বিক্রি ও বিল, প্রিন্টসহ', 'Daily sales and bills with print')}</span></li>
      <li>${icon('check')}<span>${L('কাস্টমারের বাকি খাতা, জমা ও হিসাব', 'Customer credit book, payments and balances')}</span></li>
      <li>${icon('check')}<span>${L('প্রতিটি দোকানের ডাটা আলাদা ও সুরক্ষিত', 'Every shop’s data is separate and protected')}</span></li></ul></div>
      <p class="art-foot sm" style="opacity:.6">${L('মোবাইল, ট্যাবলেট ও কম্পিউটারে চলে', 'Works on phone, tablet and computer')}</p></section>
    <section class="auth-form"><div class="auth-box">${inner}</div></section></div>`.toString();
}

function renderAuth(mode = 'in') {
  const up = mode === 'up';
  authShell(html`
    <div><h1>${up ? L('নতুন অ্যাকাউন্ট খুলুন', 'Create your account') : L('লগইন করুন', 'Sign in')}</h1>
    <p class="muted" style="margin-top:4px">${up ? L('দোকান খোলার জন্য প্রথমে একটি অ্যাকাউন্ট দরকার।', 'You need an account first to open a shop.') : L('আপনার দোকানের হিসাবে ফিরে আসুন।', 'Welcome back to your shop.')}</p></div>
    <button class="btn btn-outline btn-lg btn-block" id="g">
      <svg class="i" viewBox="0 0 24 24" style="stroke:none"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.4z"/><path fill="#34A853" d="M12 23c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.4 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.6 13.7a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4z"/><path fill="#EA4335" d="M12 5.4c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.4 11.4 0 0 0 12 1 11.5 11.5 0 0 0 1.8 6.3l3.8 3C6.5 6.5 9 5.4 12 5.4z"/></svg>
      ${L('Google দিয়ে চালিয়ে যান', 'Continue with Google')}</button>
    <div class="divider">${L('অথবা ইমেইল দিয়ে', 'or with email')}</div>
    <form id="f" class="stack" style="gap:14px" novalidate>
      ${up ? html`<div class="field"><label for="nm">${L('আপনার নাম', 'Your name')}</label><input id="nm" class="input" autocomplete="name" required></div>` : ''}
      <div class="field"><label for="em">${L('ইমেইল', 'Email')}</label><input id="em" type="email" class="input" autocomplete="email" inputmode="email" required></div>
      <div class="field"><label for="pw">${L('পাসওয়ার্ড', 'Password')}</label><input id="pw" type="password" class="input" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" required></div>
      <div class="err-box hidden" id="err"></div><div class="info-box hidden" id="info"></div>
      <button class="btn btn-primary btn-lg btn-block" type="submit">${up ? L('অ্যাকাউন্ট খুলুন', 'Create account') : L('লগইন', 'Sign in')}</button>
    </form>
    <div class="row between wrap sm">
      ${up ? html`<span></span>` : html`<button class="btn btn-ghost btn-sm" id="forgot">${L('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}</button>`}
      <button class="btn btn-ghost btn-sm" id="sw">${up ? L('আগে থেকেই অ্যাকাউন্ট আছে? লগইন', 'Have an account? Sign in') : L('নতুন? অ্যাকাউন্ট খুলুন', 'New here? Create account')}</button>
    </div>
    <div class="row" style="justify-content:center;gap:6px"><button class="btn btn-ghost btn-sm" id="lg">${icon('globe', 'i-sm')} ${S.lang === 'bn' ? 'English' : 'বাংলা'}</button></div>`);
  const err = (m) => { const e = $('#err'); e.textContent = m; e.classList.remove('hidden'); $('#info').classList.add('hidden'); };
  const redirectTo = location.origin + location.pathname;
  $('#sw').onclick = () => renderAuth(up ? 'in' : 'up');
  $('#lg').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); renderAuth(mode); };
  $('#g').onclick = async (ev) => busy(ev.currentTarget, async () => {
    const r = await S.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (r.error) err(explain(r.error));
  });
  const fg = $('#forgot');
  if (fg) fg.onclick = async () => {
    const email = $('#em').value.trim();
    if (!email) return err(L('আগে ইমেইল লিখুন', 'Enter your email first'));
    const r = await S.sb.auth.resetPasswordForEmail(email, { redirectTo });
    if (r.error) return err(explain(r.error));
    $('#err').classList.add('hidden'); const i = $('#info'); i.textContent = L('পাসওয়ার্ড বদলের লিংক ইমেইলে পাঠানো হয়েছে।', 'A password reset link was sent to your email.'); i.classList.remove('hidden');
  };
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#em').value.trim(), password = $('#pw').value;
    if (!email || password.length < 6) return err(L('ইমেইল ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন', 'Enter an email and a password of 6+ characters'));
    await busy($('#f button[type=submit]'), async () => {
      if (up) {
        const full_name = $('#nm').value.trim();
        const r = await S.sb.auth.signUp({ email, password, options: { data: { full_name }, emailRedirectTo: redirectTo } });
        if (r.error) return err(explain(r.error));
        if (!r.data.session) { $('#err').classList.add('hidden'); const i = $('#info'); i.textContent = L('আপনার ইমেইলে একটি যাচাইয়ের লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে তারপর লগইন করুন।', 'We sent a confirmation link to your email. Click it, then sign in.'); i.classList.remove('hidden'); }
      } else {
        const r = await S.sb.auth.signInWithPassword({ email, password });
        if (r.error) return err(explain(r.error));
      }
    });
  };
}

function renderNewPassword() {
  authShell(html`<div><h1>${L('নতুন পাসওয়ার্ড দিন', 'Set a new password')}</h1></div>
    <form id="f" class="stack" style="gap:14px"><div class="field"><label>${L('নতুন পাসওয়ার্ড', 'New password')}</label><input id="pw" type="password" minlength="6" class="input" autocomplete="new-password" required></div>
    <div class="err-box hidden" id="err"></div><button class="btn btn-primary btn-lg btn-block">${L('সংরক্ষণ', 'Save')}</button></form>`);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const r = await S.sb.auth.updateUser({ password: $('#pw').value });
    if (r.error) { const x = $('#err'); x.textContent = explain(r.error); x.classList.remove('hidden'); return; }
    toast(L('পাসওয়ার্ড বদলানো হয়েছে', 'Password updated'), { type: 'ok' });
    const { data } = await S.sb.auth.getSession(); S.user = null; await start(data.session.user);
  };
}

// first shop (or another shop) creation
function renderOnboarding(first) {
  const form = html`<form id="f" class="stack" style="gap:14px" novalidate>
    <div class="field"><label for="sn">${L('দোকানের নাম', 'Shop name')} *</label><input id="sn" class="input lg" maxlength="80" placeholder="${L('যেমন: রহিম স্টোর', 'e.g. Rahim Store')}" required></div>
    <div class="field"><label for="sp">${L('মোবাইল নম্বর (ঐচ্ছিক)', 'Phone (optional)')}</label><input id="sp" class="input" inputmode="tel" autocomplete="tel"></div>
    <div class="field"><label for="so">${L('আপনার নাম', 'Your name')}</label><input id="so" class="input" autocomplete="name" value="${S.user?.user_metadata?.full_name || ''}"></div>
    <div class="err-box hidden" id="err"></div></form>`;
  const submit = async (btn) => busy(btn, async () => {
    const name = $('#sn').value.trim();
    if (name.length < 2) { const e = $('#err'); e.textContent = L('দোকানের নাম লিখুন', 'Enter the shop name'); e.classList.remove('hidden'); return; }
    try {
      const id = await rpc('create_shop', { p_name: name, p_phone: $('#sp').value.trim() || null, p_display_name: $('#so').value.trim() || null });
      await loadShops(); setShop(S.shops.find((s) => s.id === id)); localStorage.setItem('dk_shop', id);
      $$('.overlay').forEach((o) => o.remove());
      location.hash = '#/dashboard'; renderShell(); route();
      toast(L('দোকান তৈরি হয়েছে। এখন পণ্য যোগ করুন।', 'Shop created. Now add your products.'), { type: 'ok' });
    } catch (e) { const x = $('#err'); x.textContent = e.message; x.classList.remove('hidden'); }
  });
  if (first) {
    authShell(html`<div><h1>${L('আপনার দোকান খুলুন', 'Open your shop')}</h1><p class="muted" style="margin-top:4px">${L('নাম দিলেই হিসাব শুরু। বাকিটা পরে Settings থেকে সাজাতে পারবেন।', 'Just a name to begin. Style the rest later in Settings.')}</p></div>${form}
      <button class="btn btn-primary btn-lg btn-block" id="go">${L('দোকান তৈরি করুন', 'Create shop')}</button>
      <button class="btn btn-ghost btn-sm" id="so-out">${icon('logout', 'i-sm')} ${L('লগআউট', 'Sign out')}</button>`);
    $('#go').onclick = (e) => submit(e.currentTarget);
    $('#f').onsubmit = (e) => { e.preventDefault(); submit($('#go')); };
    $('#so-out').onclick = () => S.sb.auth.signOut();
  } else {
    openModal({ title: L('নতুন দোকান যোগ করুন', 'Add another shop'), body: form, footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="go">${L('তৈরি করুন', 'Create')}</button>`,
      onMount: (el) => { el.querySelector('#go').onclick = (e) => submit(e.currentTarget); el.querySelector('#f').onsubmit = (e) => { e.preventDefault(); submit(el.querySelector('#go')); }; } });
  }
}

// ------------------------------------------------------------------ shell ----
const NAV = () => [
  { id: 'dashboard', ic: 'home', t: L('ড্যাশবোর্ড', 'Dashboard'), show: true, g: 'main' },
  { id: 'pos', ic: 'cart', t: L('নতুন বিক্রি', 'New Sale'), show: can('sell'), g: 'main' },
  { id: 'bills', ic: 'file', t: L('বিলসমূহ', 'Bills'), show: true, g: 'main' },
  { id: 'credit', ic: 'book', t: L('বাকি খাতা', 'Credit Book'), show: true, g: 'main' },
  { id: 'products', ic: 'box', t: L('পণ্য ও স্টক', 'Products & Stock'), show: true, g: 'main' },
  { id: 'purchases', ic: 'truck', t: L('কেনাকাটা', 'Purchases'), show: can('purchase'), g: 'main' },
  { id: 'expenses', ic: 'wallet', t: L('খরচ', 'Expenses'), show: true, g: 'main' },
  { id: 'reports', ic: 'chart', t: L('রিপোর্ট', 'Reports'), show: can('report'), g: 'main' },
  { id: 'team', ic: 'users', t: L('কর্মচারী', 'Team'), show: can('team'), g: 'manage' },
  { id: 'activity', ic: 'list', t: L('অ্যাক্টিভিটি লগ', 'Activity Log'), show: can('audit'), g: 'manage' },
  { id: 'settings', ic: 'settings', t: L('সেটিংস', 'Settings'), show: can('settings'), g: 'manage' },
  { id: 'admin', ic: 'shield', t: L('সুপার অ্যাডমিন', 'Super Admin'), show: S.isAdmin, g: 'manage' },
].filter((n) => n.show);

let curPage = 'dashboard';
const navLink = (n) => html`<a href="#/${n.id}" data-nav="${n.id}" class="${curPage === n.id ? 'active' : ''}">${icon(n.ic)}<span>${n.t}</span></a>`;

export function renderShell() {
  const nav = NAV(); const main = nav.filter((n) => n.g === 'main'); const manage = nav.filter((n) => n.g === 'manage');
  const s = S.shop;
  const logo = s && s.logo_url ? html`<span class="logo"><img src="${s.logo_url}" alt=""></span>` : html`<span class="logo">${s ? (s.name.trim()[0] || 'দ').toUpperCase() : 'দ'}</span>`;
  const mobileTabs = [
    { id: 'dashboard', ic: 'home', t: L('হোম', 'Home') },
    { id: 'credit', ic: 'book', t: L('বাকি', 'Credit') },
    can('sell') ? { id: 'pos', ic: 'plus', t: L('বিক্রি', 'Sell'), fab: true } : { id: 'bills', ic: 'file', t: L('বিল', 'Bills') },
    { id: 'products', ic: 'box', t: L('পণ্য', 'Stock') },
  ];
  root.innerHTML = html`<div class="app">
    <aside class="side">
      <div class="brandbar">${logo}<div><b class="truncate" style="max-width:150px">${s ? s.name : CONFIG.APP_NAME}</b><small>${S.role ? ROLE_LABEL()[S.role] : L('সুপার অ্যাডমিন', 'Super Admin')}</small></div></div>
      <nav class="nav">${main.map(navLink)}${manage.length ? html`<div class="nav-label">${L('ম্যানেজমেন্ট', 'Manage')}</div>${manage.map(navLink)}` : ''}</nav>
      <div class="side-foot">${CONFIG.APP_NAME} · ${S.user?.email || ''}</div>
    </aside>
    <div class="main">
      <header class="topbar no-print">
        <span class="avatar xs" style="background:var(--brand);color:var(--brand-ink);display:none" id="mini-logo">${s ? s.name.trim()[0] : ''}</span>
        <div class="title grow truncate" id="ptitle"></div>
        <button class="btn btn-ghost btn-icon btn-sm" id="b-lang" title="${L('ভাষা', 'Language')}" aria-label="${L('ভাষা', 'Language')}"><b style="font-size:.78rem">${S.lang === 'bn' ? 'EN' : 'বাং'}</b></button>
        <button class="btn btn-ghost btn-icon btn-sm" id="b-theme" aria-label="${L('থিম', 'Theme')}">${icon(S.theme === 'dark' ? 'sun' : 'moon')}</button>
        <button class="btn btn-ghost btn-icon btn-sm" id="b-user" aria-label="${L('অ্যাকাউন্ট', 'Account')}">${icon('user')}</button>
      </header>
      <main id="page" class="page"></main>
    </div></div>
    <nav class="tabbar no-print">${mobileTabs.map((t) => t.fab
      ? html`<a href="#/${t.id}" class="fab" data-nav="${t.id}"><span class="circle">${icon('plus', 'i-lg')}</span><span class="lbl">${t.t}</span></a>`
      : html`<a href="#/${t.id}" data-nav="${t.id}" class="${curPage === t.id ? 'active' : ''}">${icon(t.ic)}<span>${t.t}</span></a>`)}
      <button id="b-more">${icon('menu')}<span>${L('আরও', 'More')}</span></button></nav>`.toString();
  $('#b-lang').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); renderShell(); route(); };
  $('#b-theme').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); renderShell(); route(); };
  $('#b-user').onclick = openAccount;
  $('#b-more').onclick = openMore;
}

function openMore() {
  const nav = NAV();
  const m = openModal({ title: L('মেনু', 'Menu'), body: html`<div class="grid g2 keep" style="gap:10px">${nav.map((n) => html`<a class="tile-link" href="#/${n.id}" data-close>${raw(`<span class="ic">${icon(n.ic)}</span>`)}<span>${n.t}</span></a>`)}</div>` });
  return m;
}

function openAccount() {
  const m = openModal({
    title: L('আমার অ্যাকাউন্ট', 'My account'),
    body: html`<div class="stack" style="gap:16px">
      <div class="row">${avatar(S.user?.email, null, 'sm')}<div class="grow"><b class="truncate" style="display:block">${S.user?.user_metadata?.full_name || S.user?.email}</b><span class="muted sm">${S.user?.email} ${S.role ? '· ' + ROLE_LABEL()[S.role] : ''}</span></div></div>
      ${S.shops.length ? html`<div class="field"><label>${L('দোকান বদলান', 'Switch shop')}</label><select class="select" id="sw-shop">${S.shops.map((s) => html`<option value="${s.id}" ${S.shop && s.id === S.shop.id ? 'selected' : ''}>${s.name}</option>`)}</select></div>` : ''}
      <div class="row wrap"><button class="btn btn-outline" id="a-new">${icon('plus', 'i-sm')} ${L('নতুন দোকান', 'Add shop')}</button>
        <button class="btn btn-outline" id="a-lang">${icon('globe', 'i-sm')} ${S.lang === 'bn' ? 'English' : 'বাংলা'}</button>
        <button class="btn btn-outline" id="a-theme">${icon(S.theme === 'dark' ? 'sun' : 'moon', 'i-sm')} ${S.theme === 'dark' ? L('লাইট', 'Light') : L('ডার্ক', 'Dark')}</button></div>
    </div>`,
    footer: html`<button class="btn btn-soft-danger" id="a-out">${icon('logout', 'i-sm')} ${L('লগআউট', 'Sign out')}</button>`,
    onMount: (el) => {
      const sw = el.querySelector('#sw-shop');
      if (sw) sw.onchange = () => { setShop(S.shops.find((s) => s.id === sw.value)); m.close(); renderShell(); location.hash = '#/dashboard'; route(); };
      el.querySelector('#a-new').onclick = () => { m.close(); renderOnboarding(false); };
      el.querySelector('#a-lang').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); m.close(); renderShell(); route(); };
      el.querySelector('#a-theme').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); m.close(); renderShell(); route(); };
      el.querySelector('#a-out').onclick = async () => { m.close(); await S.sb.auth.signOut(); };
    },
  });
}

// ----------------------------------------------------------------- router ----
const PAGES = {
  dashboard: () => import('./pages/dashboard.js'),
  pos: () => import('./pages/pos.js'),
  bills: () => import('./pages/bills.js'),
  products: () => import('./pages/products.js'),
  purchases: () => import('./pages/purchases.js'),
  credit: () => import('./pages/credit.js'),
  customer: () => import('./pages/customer.js'),
  expenses: () => import('./pages/expenses.js'),
  reports: () => import('./pages/reports.js'),
  team: () => import('./pages/team.js'),
  activity: () => import('./pages/activity.js'),
  settings: () => import('./pages/settings.js'),
  admin: () => import('./pages/admin.js'),
};
const GUARD = { pos: 'sell', purchases: 'purchase', reports: 'report', team: 'team', activity: 'audit', settings: 'settings' };
let seq = 0, cleanup = null;

export async function route() {
  if (!S.user) return;
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [page0, ...params] = h.split('/');
  const page = PAGES[page0] ? page0 : 'dashboard';
  const my = ++seq;
  if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
  curPage = page === 'customer' ? 'credit' : page;
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === curPage));
  const el = $('#page'); if (!el) return;
  window.scrollTo(0, 0);
  if (page !== 'admin' && !S.shop) { el.innerHTML = emptyState('store', L('কোনো দোকান নেই', 'No shop yet')).toString(); return; }
  if ((GUARD[page] && !can(GUARD[page])) || (page === 'admin' && !S.isAdmin)) {
    el.innerHTML = emptyState('shield', L('এই পেজ দেখার অনুমতি নেই', 'You do not have access to this page')).toString(); setTitle(''); return;
  }
  el.innerHTML = loadingBox().toString();
  try {
    const mod = await PAGES[page]();
    if (my !== seq) return;
    const ctx = { el, params, alive: () => my === seq, title: setTitle, go: (p) => { location.hash = '#/' + p; }, rerender: () => route() };
    cleanup = (await mod.render(ctx)) || null;
  } catch (e) {
    console.error(e);
    if (my === seq) el.innerHTML = html`<div class="card">${emptyState('alert', L('পেজটি লোড করা যায়নি', 'Could not load this page'), e.message || '')}<div class="center"><button class="btn btn-outline" id="retry">${L('আবার চেষ্টা করুন', 'Try again')}</button></div></div>`.toString();
    const r = $('#retry'); if (r) r.onclick = route;
  }
}
function setTitle(t) { const p = $('#ptitle'); if (p) p.textContent = t || ''; document.title = (t ? t + ' · ' : '') + (S.shop ? S.shop.name : CONFIG.APP_NAME); }

window.addEventListener('hashchange', route);
boot();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
