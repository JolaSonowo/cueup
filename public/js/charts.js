/* Cueup: small charts for the promoter and admin dashboards. One series per chart, drawn as SVG columns at the real width,
   with a hover tooltip and a table for screen readers and anyone who'd rather read the numbers. */
import { esc, fmtCount } from './ui.js';

const day = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const niceMax = v => { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

// Draws the columns at the plot's real pixel width, so text and bars stay the same size on any screen.
function drawColumns(points, unit, W) {
  const H = 170, L = 34, B = 22, T = 10, R = 4;
  const max = niceMax(Math.max(1, ...points.map(p => p.n)));
  const slot = (W - L - R) / points.length;
  const bw = Math.max(2, Math.min(24, slot - 2)); // 2px surface gap between neighbours
  const y = v => T + (H - T - B) * (1 - v / max);
  const bars = points.map((p, i) => {
    const x = L + i * slot + (slot - bw) / 2, top = y(p.n), h = H - B - top;
    const r = Math.min(4, h, bw / 2);
    const d = h <= 0 ? '' : `M${x},${H - B}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${H - B}Z`;
    return `<g class="ch-col" data-tip="${esc(day(p.date))}: ${fmtCount(p.n)}${unit ? ' ' + esc(unit) : ''}"><rect class="ch-hit" x="${L + i * slot}" y="${T}" width="${slot}" height="${H - T - B}"/>${d ? `<path class="ch-bar" d="${d}"/>` : ''}</g>`;
  }).join('');
  const ticks = [0, max / 2, max].map(v => `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ch-ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmtCount(v)}</text>`).join('');
  const xl = [[0, 'start'], [Math.floor(points.length / 2), 'middle'], [points.length - 1, 'end']]
    .map(([i, a]) => `<text class="ch-ax" x="${a === 'start' ? L : a === 'end' ? W - R : L + i * slot + slot / 2}" y="${H - 5}" text-anchor="${a}">${esc(day(points[i].date))}</text>`).join('');
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${ticks}${bars}${xl}</svg>`;
}

/** Daily columns. `points` is [{ date, n }], oldest first. Drawn by bindCharts once it's on the page. */
export function dailyChart(points, { title, unit = '' } = {}) {
  const total = points.reduce((a, p) => a + p.n, 0);
  return `<figure class="vchart">
    <figcaption><span class="ch-title">${esc(title)}</span><span class="ch-total">${fmtCount(total)}<small> in ${points.length} days</small></span></figcaption>
    <div class="ch-plot" role="img" aria-label="${esc(title)}: ${fmtCount(total)} over ${points.length} days" data-unit="${esc(unit)}" data-points="${esc(JSON.stringify(points))}"><div class="ch-tip" hidden></div></div>
    <details class="ch-table"><summary>Show as table</summary><table><thead><tr><th>Day</th><th>${esc(title)}</th></tr></thead><tbody>${points.slice().reverse().map(p => `<tr><td>${esc(day(p.date))}</td><td>${fmtCount(p.n)}</td></tr>`).join('')}</tbody></table></details>
  </figure>`;
}

/** A ranked list with a bar behind each value: [{ label, href?, value }]. */
export function rankList(items, { title, unit = '' } = {}) {
  const max = Math.max(1, ...items.map(i => i.value));
  return `<figure class="rank">
    <figcaption class="ch-title">${esc(title)}</figcaption>
    ${items.length ? `<ol>${items.map(i => `<li><span class="rank-label">${i.href ? `<a href="${esc(i.href)}">${esc(i.label)}</a>` : esc(i.label)}</span><span class="rank-track"><span class="rank-bar" style="width:${Math.max(2, (i.value / max) * 100)}%"></span></span><span class="rank-val">${fmtCount(i.value)}${unit ? ` <small>${esc(unit)}</small>` : ''}</span></li>`).join('')}</ol>` : '<p class="dim small">No data yet.</p>'}
  </figure>`;
}

/** Hover tooltips for every chart inside `root`. */
export function bindCharts(root) {
  for (const plot of root.querySelectorAll('.ch-plot')) {
    const tip = plot.querySelector('.ch-tip');
    const points = JSON.parse(plot.dataset.points);
    let width = 0;
    const draw = () => {
      const w = Math.floor(plot.clientWidth);
      if (!w || w === width) return;
      width = w;
      plot.querySelector('svg')?.remove();
      plot.insertAdjacentHTML('afterbegin', drawColumns(points, plot.dataset.unit, w));
    };
    draw();
    new ResizeObserver(draw).observe(plot);
    const show = e => {
      const col = e.target.closest('.ch-col');
      for (const c of plot.querySelectorAll('.ch-col.on')) c.classList.remove('on');
      if (!col) { tip.hidden = true; return; }
      col.classList.add('on');
      tip.textContent = col.dataset.tip;
      tip.hidden = false;
      const box = plot.getBoundingClientRect(), r = col.getBoundingClientRect();
      tip.style.left = `${Math.min(box.width - tip.offsetWidth, Math.max(0, r.left - box.left + r.width / 2 - tip.offsetWidth / 2))}px`;
    };
    plot.addEventListener('pointermove', show);
    plot.addEventListener('pointerdown', show);
    plot.addEventListener('pointerleave', () => { tip.hidden = true; for (const c of plot.querySelectorAll('.ch-col.on')) c.classList.remove('on'); });
  }
}
