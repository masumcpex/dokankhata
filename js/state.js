// Global app state + language + permissions
export const S = {
  lang: localStorage.getItem('dk_lang') || 'bn',
  theme: localStorage.getItem('dk_theme') || 'dark',
  sb: null, user: null, shops: [], shop: null, role: null, isAdmin: false,
};

// L('বাংলা', 'English') — returns the string for the active language
export const L = (bn, en) => (S.lang === 'bn' ? bn : en);

export const ROLE_LABEL = () => ({
  owner: L('দোকান মালিক', 'Shop Owner'),
  manager: L('ম্যানেজার', 'Manager'),
  staff: L('কর্মচারী', 'Staff'),
  viewer: L('দর্শক', 'Viewer'),
});

const M = {
  sell: ['owner', 'manager', 'staff'],
  purchase: ['owner', 'manager', 'staff'],
  stock: ['owner', 'manager', 'staff'],
  stocktake: ['owner', 'manager'],
  product: ['owner', 'manager'],
  customerNew: ['owner', 'manager', 'staff'],
  customerEdit: ['owner', 'manager'],
  credit: ['owner', 'manager', 'staff'],
  void: ['owner', 'manager'],
  expense: ['owner', 'manager'],
  report: ['owner', 'manager', 'viewer'],
  seeCost: ['owner', 'manager'],
  audit: ['owner', 'manager'],
  team: ['owner'],
  settings: ['owner'],
  books: ['owner', 'manager'],
};
export const can = (a) => !!(S.role && M[a] && M[a].includes(S.role));

export function setLang(l) { S.lang = l; localStorage.setItem('dk_lang', l); document.documentElement.lang = l === 'bn' ? 'bn' : 'en'; }
export function setTheme(t) { S.theme = t; localStorage.setItem('dk_theme', t); document.documentElement.dataset.theme = t; { const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = t === 'dark' ? '#0b0b0c' : '#f6f3ee'; } applyBrand(S.shop && S.shop.brand_color); }

// ---- per-shop brand colour (keeps text readable in light & dark mode) ----
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
const lum = (c) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export function applyBrand(hex) {
  const root = document.documentElement.style;
  const props = ['--brand', '--brand-ink', '--brand-strong', '--brand-soft'];
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex) || hex.toLowerCase() === '#14604a') { props.forEach((p) => root.removeProperty(p)); return; }
  let c = hex2rgb(hex);
  const white = [255, 255, 255], black = [0, 0, 0];
  const dark = document.documentElement.dataset.theme === 'dark';
  if (dark) { while (contrast(c, [22, 29, 25]) < 4.5 && c.some((v) => v < 250)) c = mix(c, white, .08); }
  else { while (contrast(c, white) < 4.5 && c.some((v) => v > 5)) c = mix(c, black, .08); }
  const ink = contrast(c, white) >= contrast(c, [10, 18, 14]) ? '#ffffff' : '#07130d';
  root.setProperty('--brand', rgb2hex(c));
  root.setProperty('--brand-ink', ink);
  root.setProperty('--brand-strong', rgb2hex(dark ? mix(c, white, .25) : mix(c, black, .22)));
  root.setProperty('--brand-soft', rgb2hex(dark ? mix(c, [22, 29, 25], .78) : mix(c, white, .86)));
}
