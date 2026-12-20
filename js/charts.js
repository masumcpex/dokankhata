// Tiny dependency-free SVG bar chart
import { S } from './state.js';
const compact = (v) => new Intl.NumberFormat(S.lang === 'bn' ? 'bn-BD' : 'en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
function niceStep(max, ticks) {
  const raw = max / ticks, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
export function barChart(el, data, { label, value, tip }) {
  const W = Math.max(280, el.clientWidth || 600), H = 220, pl = 46, pr = 8, pt = 10, pb = 26;
  const iw = W - pl - pr, ih = H - pt - pb, n = data.length;
  const max = Math.max(...data.map((d) => d.v), 0);
  const step = niceStep(max || 1, 4), top = Math.max(step * Math.ceil((max || 1) / step), step);
  const y = (v) => pt + ih - (v / top) * ih;
  const slot = iw / n, bw = Math.max(3, Math.min(34, slot * 0.64));
  const every = Math.ceil(n / Math.max(2, Math.floor(iw / 52)));
  let g = '';
  for (let t = 0; t <= top + 1e-9; t += step) g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end">${compact(t)}</text>`;
  let bars = '';
  data.forEach((d, i) => {
    const x = pl + slot * i + (slot - bw) / 2, h = Math.max(d.v > 0 ? 2 : 0, ih - (y(d.v) - pt));
    bars += `<rect class="bar${i === n - 1 ? ' last' : ''}" x="${x}" y="${pt + ih - h}" width="${bw}" height="${h}" rx="3"/>`;
    bars += `<rect data-i="${i}" x="${pl + slot * i}" y="${pt}" width="${slot}" height="${ih}" fill="transparent"/>`;
    if (i % every === 0 || i === n - 1) bars += `<text x="${x + bw / 2}" y="${H - 7}" text-anchor="middle">${label(d, i)}</text>`;
  });
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${g}${bars}</svg><div class="chart-tip"></div>`;
  const tipEl = el.querySelector('.chart-tip');
  const show = (i) => { tipEl.textContent = tip(data[i]); };
  show(n - 1);
  el.querySelectorAll('rect[data-i]').forEach((r) => { const i = +r.dataset.i; r.addEventListener('mouseenter', () => show(i)); r.addEventListener('click', () => show(i)); r.addEventListener('touchstart', () => show(i), { passive: true }); });
}
