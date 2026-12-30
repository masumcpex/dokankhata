import { S, L, setLang, setTheme, applyBrand, can, ROLE_LABEL } from './state.js';
import { mailto, html, raw, icon, $, $$, on, toast, openModal, busy, avatar, loadingBox, emptyState, legalLinks, userPhoto, LINKS } from './ui.js';
import { CONFIG } from './config.js';
import { isConfigured, initClient, run, rpc, explain } from './api.js';

const root = document.getElementById('app');

async function boot() {
  const jm = /^#\/join\?c=([A-Za-z0-9-]{8,20})/.exec(location.hash);
  if (jm) { try { localStorage.setItem('dk_join', jm[1].toUpperCase()); } catch (e) { } history.replaceState(null, '', location.pathname + location.search); }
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
  const jc = localStorage.getItem('dk_join');
  if (jc) localStorage.removeItem('dk_join');
  if (jc && (S.shops.length || S.isAdmin)) toast(L('এই Gmail দিয়ে দোকান আছে, তাই কাস্টমার লিংক ব্যবহার হয়নি। কাস্টমার হিসাবের জন্য অন্য Gmail ব্যবহার করুন।', 'This Gmail already has a shop, so the customer link was not used. Use a different Gmail for a customer account.'), { type: 'err' });
  if (!S.shops.length && !S.isAdmin) {
    if (jc) {
      try {
        const rc = (await S.sb.rpc('cust_redeem', { p_code: jc })).data;
        if (rc !== 'ok') toast(rc === 'taken' ? L('এই বুক আগেই অন্য Gmail-এর সাথে যুক্ত। দোকানদারকে জানান।', 'This book is already linked to another Gmail. Tell the shopkeeper.') : rc === 'locked' ? L('অনেকবার ভুল হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।', 'Too many attempts. Try again later.') : L('লিংকটি ভুল বা মেয়াদ শেষ। দোকানদারের কাছে নতুন লিংক চান।', 'This link is wrong or expired. Ask the shopkeeper for a new one.'), { type: 'err' });
      } catch (e) { toast(explain(e), { type: 'err' }); }
    }
    try { await S.sb.rpc('cust_claim_invites'); } catch (e) { }
    try { const ca = (await S.sb.rpc('cust_my_accounts')).data; if (ca && ca.length) return renderCustomerHome(ca); } catch (e) { }
    let acc = null; try { acc = (await S.sb.rpc('my_access')).data; } catch (e) { }
    return acc && acc.can_create ? renderOnboarding(true) : renderGate();
  }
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

const brandMark = () => html`<div class="row" style="gap:12px"><span class="logo" style="width:42px;height:42px;border-radius:11px;background:var(--brand);color:var(--brand-ink);display:grid;place-items:center;font-weight:700;font-size:1.15rem;letter-spacing:-.5px">C</span><b style="font-size:1.25rem;color:inherit">${CONFIG.APP_NAME}</b></div>`;

function renderSetup() {
  root.innerHTML = html`<div class="center-screen"><div class="card stack" style="max-width:560px">
    ${brandMark()}
    <h1>${L('শুরু করার আগে একটি ধাপ বাকি', 'One step before you start')}</h1>
    <p>${L('এই ওয়েবসাইট আপনার Supabase ডাটাবেসের সাথে যুক্ত হবে। ', 'This site connects to your Supabase database. ')}<b>js/config.js</b> ${L('ফাইলে দুটি তথ্য বসান:', 'needs two values:')}</p>
    <ol style="margin:0;padding-left:20px;display:grid;gap:6px"><li><code>SUPABASE_URL</code></li><li><code>SUPABASE_ANON_KEY</code></li></ol>
    <p class="muted sm">${L('বিস্তারিত ধাপ README.md ফাইলে বাংলায় লেখা আছে।', 'Step-by-step help is in README.md.')}</p></div></div>`.toString();
}

function authShell(inner) {
  root.innerHTML = html`<div class="auth2">
    <main class="auth2-card">${brandMark()}${inner}</main>
    <footer class="auth2-foot">${legalLinks()}<span class="muted xs"><a href="${mailto('info@masumcpex.com')}">info@masumcpex.com</a> · <a href="${mailto('contact@masumcpex.com')}">contact@masumcpex.com</a></span><span class="muted xs">© 2026 CPEX Shop</span></footer></div>`.toString();
}

function renderAuth(mode = 'in') {
  const up = mode === 'up';
  const joining = !!localStorage.getItem('dk_join');
  const MAIL = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
  const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const USER = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  authShell(html`
    <div class="a2-tabs"><button type="button" class="${up ? '' : 'on'}" data-mode="in">${L('সাইন ইন', 'Sign In')}</button><button type="button" class="${up ? 'on' : ''}" data-mode="up">${L('রেজিস্টার', 'Register')}</button></div>
    <div><h1 class="a2-h">${up ? L('অ্যাকাউন্ট খুলুন', 'Create Account') : L('স্বাগতম!', 'Welcome Back!')}</h1>
    <p class="a2-sub">${up ? L('অ্যাকাউন্ট খোলার পর দোকান খুলতে অ্যাডমিনের দেওয়া গোপন কোড লাগবে।', 'After signing up you need the secret code from the admin to open a shop.') : L('আপনার দোকানের বিক্রি, স্টক ও বাকি খাতা সামলাতে সাইন ইন করুন।', 'Sign in to manage your shop sales, stock and credit book.')}</p></div>
    ${joining ? html`<div class="info-box">${L('কাস্টমার হিসাব দেখতে নিচের "Google" বোতাম দিয়ে নিজের Gmail বেছে নিন। কোড নিজে থেকে বসে যাবে।', 'To see your account, tap the Google button below and pick your Gmail. The code is applied automatically.')}</div>` : ''}
    <form id="f" class="stack" style="gap:16px" novalidate>
      ${up ? html`<div class="a2-field"><label for="nm">${L('আপনার নাম', 'Full Name')}</label><div class="a2-in">${raw(USER)}<input id="nm" autocomplete="name" placeholder="${L('আপনার নাম লিখুন', 'Enter your name')}" required></div></div>` : ''}
      <div class="a2-field"><label for="em">${L('ইমেইল', 'Email Address')}</label><div class="a2-in">${raw(MAIL)}<input id="em" type="email" autocomplete="email" inputmode="email" placeholder="${L('আপনার ইমেইল লিখুন', 'Enter your email')}" required></div></div>
      <div class="a2-field"><label for="pw">${L('পাসওয়ার্ড', 'Password')}</label><div class="a2-in">${raw(LOCK)}<input id="pw" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${L('আপনার পাসওয়ার্ড লিখুন', 'Enter your password')}" required><button type="button" class="a2-eye" id="eye" aria-label="show password">${raw(EYE)}</button></div></div>
      ${up ? '' : html`<div class="a2-forgot"><button type="button" id="forgot">${L('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot Password?')}</button></div>`}
      <div class="err-box hidden" id="err"></div><div class="info-box hidden" id="info"></div>
      <button class="a2-main" type="submit">${up ? L('অ্যাকাউন্ট খুলুন', 'Create Account') : L('সাইন ইন', 'Sign In')}</button>
    </form>
    <div class="a2-or"><span>${L('অথবা', 'or')}</span></div>
    <div class="a2-social">
      <button class="fb" id="fb" type="button"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4h-3V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.400l-.5 3.500h-2.900v8.400A12 12 0 0 0 24 12z"/></svg>Facebook</button>
      <button class="gg" id="g" type="button"><svg viewBox="0 0 24 24"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.4z"/><path fill="#34A853" d="M12 23c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.4 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.6 13.7a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4z"/><path fill="#EA4335" d="M12 5.4c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.4 11.4 0 0 0 12 1 11.5 11.5 0 0 0 1.8 6.3l3.8 3C6.5 6.5 9 5.4 12 5.4z"/></svg>Google</button>
    </div>
    <p class="a2-switch">${up ? L('আগে থেকেই অ্যাকাউন্ট আছে?', 'Already have an account?') : L('অ্যাকাউন্ট নেই?', 'Don’t have an account?')} <button type="button" id="sw">${up ? L('সাইন ইন', 'Sign In') : L('রেজিস্টার', 'Register')}</button></p>
    <div class="row" style="justify-content:center"><a class="btn btn-ghost btn-sm" id="vrf" href="portal.html?v">${icon('shield', 'i-sm')} ${L('রিপোর্ট যাচাই করুন', 'Verify a report')}</a></div>
    <div class="row" style="justify-content:center"><button class="btn btn-ghost btn-sm" id="lg" type="button">${icon('globe', 'i-sm')} ${S.lang === 'bn' ? 'English' : 'বাংলা'}</button></div>`);
  document.querySelector('.auth2').classList.add('a2');
  document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => renderAuth(b.dataset.mode); });
  $('#eye').onclick = () => { const p = $('#pw'); p.type = p.type === 'password' ? 'text' : 'password'; };
  const err = (m) => { const e = $('#err'); e.textContent = m; e.classList.remove('hidden'); $('#info').classList.add('hidden'); };
  const redirectTo = location.origin + location.pathname;
  $('#sw').onclick = () => renderAuth(up ? 'in' : 'up');
  $('#lg').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); renderAuth(mode); };
  $('#g').onclick = async (ev) => busy(ev.currentTarget, async () => {
    const r = await S.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (r.error) err(explain(r.error));
  });
  $('#fb').onclick = async (ev) => busy(ev.currentTarget, async () => {
    const r = await S.sb.auth.signInWithOAuth({ provider: 'facebook', options: { redirectTo } });
    if (r.error) err(/provider|unsupported|not enabled/i.test(r.error.message || '') ? L('Facebook লগইন এখনো চালু করা হয়নি। এখন Google বা ইমেইল ব্যবহার করুন।', 'Facebook sign-in is not enabled yet. Use Google or email for now.') : explain(r.error));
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
    if (!email || password.length < 6) return err(L('ইমেইল ও কমপক্ষে 6 অক্ষরের পাসওয়ার্ড দিন', 'Enter an email and a password of 6+ characters'));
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

async function renderCustomerHome(accts, cur) {
  const id = cur || accts[0].customer_id;
  const root = document.getElementById('app'); root.innerHTML = loadingBox().toString();
  try {
    const d = await rpc('cust_portal', { p_customer: id });
    const { drawPortal } = await import('./portal.js');
    drawPortal(root, d, { accounts: accts, current: id, onSwitch: (v) => renderCustomerHome(accts, v), signOut: () => S.sb.auth.signOut() });
  } catch (e) { root.innerHTML = html`<div class="center-screen"><div class="card stack center" style="max-width:420px"><p>${e.message}</p><button class="btn btn-outline" id="so2">${L('লগআউট', 'Sign out')}</button></div></div>`.toString(); $('#so2').onclick = () => S.sb.auth.signOut(); }
}

function renderGate(mode = 'shop') {
  const cust = mode === 'cust';
  authShell(html`<div><div class="seg" style="width:100%;margin-bottom:12px"><button type="button" class="${cust ? '' : 'on'}" id="m-shop" style="flex:1">${L('দোকান খুলতে', 'Open a shop')}</button><button type="button" class="${cust ? 'on' : ''}" id="m-cust" style="flex:1">${L('কাস্টমার হিসাব', 'Customer account')}</button></div>
    <h1>${cust ? L('কাস্টমার কোড দিন', 'Enter your customer code') : L('গোপন কোড দিন', 'Enter your access code')}</h1>
    ${cust ? html`<p class="muted" style="margin-top:4px">${L('দোকানদারের দেওয়া কোড দিন। কোড ২৪ ঘণ্টা চলে এবং একবারই ব্যবহার করা যায়। এরপর শুধু Google দিয়ে ঢুকলেই নিজের হিসাব দেখবেন।', 'Enter the code from the shop. It works for 24 hours, once. Afterwards just sign in with Google to see your account.')}</p>` : ''}
    <p class="muted" style="margin-top:4px">${L('দোকান খুলতে অ্যাডমিনের দেওয়া কোড লাগবে। একবার কোড দিলে এই ইমেইলে আর লাগবে না।', 'You need the code given by the admin to open a shop. Once used, this email never needs it again.')}</p></div>
    <div class="info-box">${S.user?.email || ''}</div>
    ${cust ? '' : html`<div class="info-box" style="display:grid;gap:8px"><b>${L('কোড কীভাবে পাবেন?', 'How to get a code?')}</b><span>${L('নিচের বোতামে চাপ দিয়ে আমার সাথে যোগাযোগ করুন। আমি আপনাকে কোড পাঠিয়ে দেব।', 'Tap a button below to contact me. I will send you a code.')}</span>
      <a class="btn btn-primary btn-block" href="${'mailto:masumcpex@gmail.com?subject=' + encodeURIComponent('DokanKhata access code') + '&body=' + encodeURIComponent((S.user?.email || '') + '\n')}">${L('Gmail-এ লিখুন', 'Write on Gmail')}</a>
      <a class="btn btn-outline btn-block" href="https://masumcpex.com/#contact" target="_blank" rel="noopener">${L('যোগাযোগ পাতা', 'Contact page')}</a></div>`}
    <form id="f" class="stack" style="gap:14px" novalidate>
      <div class="field"><label for="ac">${L('গোপন কোড', 'Access code')}</label><input id="ac" class="input lg" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" maxlength="20" style="letter-spacing:2px;text-transform:uppercase"></div>
      <div class="err-box hidden" id="err"></div>
      <button class="btn btn-primary btn-lg btn-block" id="go" type="submit">${L('চালিয়ে যান', 'Continue')}</button>
    </form>
    <p class="muted sm">${L('কোড না থাকলে যিনি আপনাকে সাইটের লিংক দিয়েছেন তার সাথে যোগাযোগ করুন। কর্মচারী হলে দোকানের মালিক আপনাকে ইনভাইট করলেই হবে, কোড লাগবে না।', 'No code? Ask the person who gave you this site. Staff only need an invite from the shop owner, no code.')}</p>
    <div class="row between"><button class="btn btn-ghost btn-sm" id="lg">${icon('globe', 'i-sm')} ${S.lang === 'bn' ? 'English' : 'বাংলা'}</button><button class="btn btn-ghost btn-sm" id="so-out">${icon('logout', 'i-sm')} ${L('লগআউট', 'Sign out')}</button></div>`);
  const err = (m) => { const e = $('#err'); e.textContent = m; e.classList.remove('hidden'); };
  $('#lg').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); renderGate(mode); };
  $('#m-shop').onclick = () => renderGate('shop'); $('#m-cust').onclick = () => renderGate('cust');
  $('#so-out').onclick = () => S.sb.auth.signOut();
  $('#f').onsubmit = (e) => {
    e.preventDefault();
    const code = $('#ac').value.trim();
    if (code.replace(/[^A-Za-z0-9]/g, '').length < 8) return err(L('পুরো কোডটি লিখুন', 'Enter the full code'));
    busy($('#go'), async () => {
      try {
        if (cust) {
          const rc = await rpc('cust_redeem', { p_code: code });
          if (rc === 'ok') return start(S.user);
          return err(rc === 'taken' ? L('এই বুক আগেই অন্য Gmail-এর সাথে যুক্ত। দোকানদারকে জানান।', 'This book is already linked to another Gmail. Tell the shop.') : rc === 'locked' ? L('অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।', 'Too many wrong tries. Try again in 15 minutes.') : L('কোডটি সঠিক নয়, মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে', 'This code is not valid, has expired, or was already used'));
        }
        const r = await rpc('redeem_access_code', { p_code: code });
        if (r !== 'ok') return err(L('কোডটি সঠিক নয়, মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে', 'This code is not valid, has expired, or was already used'));
        renderOnboarding(true);
      } catch (x) { err(x.message); }
    });
  };
}

function renderOnboarding(first) {
  const form = html`<form id="f" class="stack" style="gap:14px" novalidate>
    <div class="field"><label for="sn">${L('দোকানের নাম', 'Shop name')} *</label><input id="sn" class="input lg" maxlength="80" placeholder="${L('যেমন: রহিম স্টোর', 'e.g. Rahim Store')}" required></div>
    <div class="field"><label for="sp">${L('মোবাইল নম্বর (ঐচ্ছিক)', 'Phone (optional)')}</label><input id="sp" class="input" inputmode="tel" autocomplete="tel"></div>
    <div class="field"><label for="so">${L('আপনার নাম (কর্মচারী তালিকা ও অ্যাক্টিভিটি লগে দেখাবে)', 'Your name (shown in the team list and activity log)')}</label><input id="so" class="input" autocomplete="name" value="${S.user?.user_metadata?.full_name || ''}"></div>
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

const NAV = () => [
  { id: 'dashboard', ic: 'home', t: L('ড্যাশবোর্ড', 'Dashboard'), show: true, g: 'main' },
  { id: 'pos', ic: 'cart', t: L('নতুন বিক্রি', 'New Sale'), show: can('sell'), g: 'main' },
  { id: 'bills', ic: 'file', t: L('বিলসমূহ', 'Bills'), show: true, g: 'main' },
  { id: 'credit', ic: 'book', t: L('বাকি খাতা', 'Credit Book'), show: true, g: 'main' },
  { id: 'products', ic: 'box', t: L('পণ্য ও স্টক', 'Products & Stock'), show: true, g: 'main' },
  { id: 'purchases', ic: 'truck', t: L('কেনাকাটা', 'Purchases'), show: can('purchase'), g: 'main' },
  { id: 'expenses', ic: 'wallet', t: L('খরচ', 'Expenses'), show: true, g: 'main' },
  { id: 'access', ic: 'shield', t: L('কাস্টমার অ্যাক্সেস', 'Customer access'), show: S.role === 'owner' || S.role === 'manager', g: 'manage' },
  { id: 'reports', ic: 'chart', t: L('রিপোর্ট', 'Reports'), show: can('report'), g: 'main' },
  { id: 'team', ic: 'users', t: L('কর্মচারী', 'Team'), show: can('team'), g: 'manage' },
  { id: 'activity', ic: 'list', t: L('অ্যাক্টিভিটি লগ', 'Activity Log'), show: can('audit'), g: 'manage' },
  { id: 'settings', ic: 'settings', t: L('সেটিংস', 'Settings'), show: can('settings'), g: 'manage' },
  { id: 'faq', ic: 'help', t: L('সাহায্য ও প্রশ্নোত্তর', 'Help & FAQ'), show: true, g: 'manage' },
  { id: 'admin', ic: 'shield', t: L('সুপার অ্যাডমিন', 'Super Admin'), show: S.isAdmin, g: 'manage' },
  { id: 'ext-att', ic: 'clock', t: L('অ্যাটেনডেন্স অ্যাপ', 'Attendance App'), href: 'https://masumcpex.com/attendance?source=pwa#sectionDashboard', show: true, g: 'manage' },
  { id: 'ext-contact', ic: 'phone', t: L('যোগাযোগ ও সাপোর্ট', 'Contact & Support'), href: LINKS.contact, show: true, g: 'manage' },
].filter((n) => n.show);

let curPage = 'dashboard';
const navLink = (n) => n.href ? html`<a href="${n.href}" target="_blank" rel="noopener">${icon(n.ic)}<span>${n.t}</span></a>` : html`<a href="#/${n.id}" data-nav="${n.id}" class="${curPage === n.id ? 'active' : ''}">${icon(n.ic)}<span>${n.t}</span></a>`;

export function renderShell() {
  const nav = NAV(); const main = nav.filter((n) => n.g === 'main'); const manage = nav.filter((n) => n.g === 'manage');
  const s = S.shop;
  const logo = s && s.logo_url ? html`<span class="logo"><img src="${s.logo_url}" alt=""></span>` : html`<span class="logo">${s ? (s.name.trim()[0] || 'C').toUpperCase() : 'C'}</span>`;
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
        <button class="btn btn-ghost btn-icon btn-sm" id="b-user" aria-label="${L('অ্যাকাউন্ট', 'Account')}">${userPhoto() ? avatar(S.user?.email, userPhoto(), 'xs round') : icon('user')}</button>
      </header>
      <main id="page" class="page"></main>
    </div></div>
    <nav class="tabbar no-print">${mobileTabs.map((t) => t.fab
      ? html`<a href="#/${t.id}?scan=1" class="fab" data-nav="${t.id}"><span class="circle">${icon('barcode', 'i-lg')}</span><span class="lbl">${t.t}</span></a>`
      : html`<a href="#/${t.id}" data-nav="${t.id}" class="${curPage === t.id ? 'active' : ''}">${icon(t.ic)}<span>${t.t}</span></a>`)}
      <button id="b-more">${icon('menu')}<span>${L('আরও', 'More')}</span></button></nav>`.toString();
  $('#b-lang').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); renderShell(); route(); };
  $('#b-theme').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); renderShell(); route(); };
  $('#b-user').onclick = openAccount;
  $('#b-more').onclick = openMore;
}

function openMore() {
  const nav = NAV();
  const m = openModal({ title: L('মেনু', 'Menu'), body: html`<div class="grid g2 keep" style="gap:10px">${nav.map((n) => html`<a class="tile-link" href="${n.href || '#/' + n.id}" ${raw(n.href ? 'target="_blank" rel="noopener"' : '')} data-close>${raw(`<span class="ic">${icon(n.ic)}</span>`)}<span>${n.t}</span></a>`)}</div>` });
  return m;
}

function openAccount() {
  const m = openModal({
    title: L('আমার অ্যাকাউন্ট', 'My account'),
    body: html`<div class="stack" style="gap:16px">
      <div class="row">${avatar(S.user?.email, userPhoto(), 'sm round')}<div class="grow"><b class="truncate" style="display:block">${S.user?.user_metadata?.full_name || S.user?.email}</b><span class="muted sm">${S.user?.email} ${S.role ? '· ' + ROLE_LABEL()[S.role] : ''}</span></div></div>
      ${S.shop ? html`<div class="muted sm">${L('দোকান', 'Shop')}: <b>${S.shop.name}</b></div>` : ''}
      <div class="row wrap">
        <button class="btn btn-outline" id="a-lang">${icon('globe', 'i-sm')} ${S.lang === 'bn' ? 'English' : 'বাংলা'}</button>
        <button class="btn btn-outline" id="a-theme">${icon(S.theme === 'dark' ? 'sun' : 'moon', 'i-sm')} ${S.theme === 'dark' ? L('লাইট', 'Light') : L('ডার্ক', 'Dark')}</button></div>
      <div class="muted xs">${legalLinks()}</div>
    </div>`,
    footer: html`<button class="btn btn-soft-danger" id="a-out">${icon('logout', 'i-sm')} ${L('লগআউট', 'Sign out')}</button>`,
    onMount: (el) => {
      el.querySelector('#a-lang').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); m.close(); renderShell(); route(); };
      el.querySelector('#a-theme').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); m.close(); renderShell(); route(); };
      el.querySelector('#a-out').onclick = async () => { m.close(); await S.sb.auth.signOut(); };
    },
  });
}

const PAGES = {
  access: () => import('./pages/settings.js').then((m) => ({ render: m.renderAccess })),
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
  faq: () => import('./pages/faq.js'),
  admin: () => import('./pages/admin.js'),
  mastercat: () => import('./pages/catalog.js').then((m) => ({ render: m.renderAdmin })),
  catalog: () => import('./pages/catalog.js').then((m) => ({ render: m.renderPick })),
};
const GUARD = { catalog: 'product', pos: 'sell', purchases: 'purchase', reports: 'report', team: 'team', activity: 'audit', settings: 'settings' };
let seq = 0, cleanup = null;

export async function route() {
  if (!S.user) return;
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [page0, ...params] = h.split('/');
  const page = PAGES[page0] ? page0 : 'dashboard';
  const my = ++seq;
  if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
  curPage = page === 'customer' ? 'credit' : page;
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === curPage));
  const old = $('#page'); if (!old) return;
  const el = old.cloneNode(false); old.replaceWith(el);
  window.scrollTo(0, 0);
  if (page !== 'admin' && page !== 'mastercat' && !S.shop) { el.innerHTML = emptyState('store', L('কোনো দোকান নেই', 'No shop yet')).toString(); return; }
  if ((GUARD[page] && !can(GUARD[page])) || ((page === 'admin' || page === 'mastercat') && !S.isAdmin)) {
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

window.addEventListener('hashchange', () => { document.querySelectorAll('body > .overlay').forEach((o) => o.remove()); route(); });
boot();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  let notified = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || notified) return;
    notified = true;
    toast(L('নতুন সংস্করণ এসেছে', 'A new version is available'), { type: 'ok', key: 'upd', ms: 120000, action: { label: L('আপডেট করুন', 'Update'), fn: () => location.reload() } });
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const check = () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); };
      document.addEventListener('visibilitychange', check);
      setInterval(check, 30 * 60 * 1000);
    }).catch(() => { });
  });
}
