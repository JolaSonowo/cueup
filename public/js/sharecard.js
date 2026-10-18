/* Cueup: shareable promo cards for a mix, drawn on a canvas.
   Story (9:16) fits Instagram Stories, Reels and TikTok; Post (4:5) fits the Instagram feed. */
import { mixArt, waveform } from './shared.js';
import { openModal, toast, esc, icon, fmtDur, cityName, genreName } from './ui.js';

const FORMATS = {
  story: { w: 1080, h: 1920, label: 'Story', hint: 'Instagram Stories, Reels and TikTok' },
  post: { w: 1080, h: 1350, label: 'Post', hint: 'Instagram feed' },
};
const LIME = '#c8f73d', INK = '#0b0b0f', WHITE = '#f4f3ef';
const DISPLAY = '"Bricolage Grotesque", system-ui, sans-serif';
const BODY = '"DM Sans", system-ui, sans-serif';

const images = new Map();
function loadImage(src) {
  if (!images.has(src)) {
    images.set(src, new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    }));
  }
  return images.get(src);
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

/** The same generated artwork the app shows for mixes without a cover, drawn into a square. */
function drawGeneratedArt(ctx, m, x, y, s) {
  const a = mixArt(m);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = a.c3;
  ctx.fillRect(0, 0, s, s);
  const glow = (cx, cy, color, reach) => {
    const far = Math.max(Math.hypot(cx, cy), Math.hypot(s - cx, cy), Math.hypot(cx, s - cy), Math.hypot(s - cx, s - cy));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, far * reach);
    g.addColorStop(0, color);
    g.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  };
  glow((s * a.x) / 100, (s * a.y) / 100, a.c1, 0.6);
  glow(s - (s * a.x) / 100, s * 0.9, a.c2, 0.7);

  // Texture, as in the app's CSS: rings, stripes, dots or rays.
  ctx.globalCompositeOperation = 'soft-light';
  ctx.strokeStyle = ctx.fillStyle = 'rgba(255,255,255,0.55)';
  if (a.p === 0) {
    ctx.lineWidth = s * 0.006;
    for (let r = s * 0.045; r < s * 0.75; r += s * 0.045) { ctx.beginPath(); ctx.arc(s / 2, s / 2, r, 0, Math.PI * 2); ctx.stroke(); }
  } else if (a.p === 1) {
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.rotate((a.ang * Math.PI) / 180);
    for (let o = -s; o < s; o += s * 0.05) ctx.fillRect(o, -s, s * 0.012, s * 2);
    ctx.restore();
  } else if (a.p === 2) {
    for (let gx = s * 0.04; gx < s; gx += s * 0.08) for (let gy = s * 0.04; gy < s; gy += s * 0.08) { ctx.beginPath(); ctx.arc(gx, gy, s * 0.014, 0, Math.PI * 2); ctx.fill(); }
  } else {
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.rotate((a.ang * Math.PI) / 180);
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, s, 0, Math.PI / 4); ctx.closePath(); ctx.fill(); ctx.rotate(Math.PI / 2); }
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  // The record label in the middle.
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.08 + s * 0.014, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = a.c3;
  ctx.fill();
  ctx.restore();
}

async function drawArt(ctx, m, x, y, s) {
  if (m.coverUrl) {
    try {
      const img = await loadImage(m.coverUrl);
      const k = Math.max(s / img.width, s / img.height);
      const w = img.width * k, h = img.height * k;
      ctx.drawImage(img, x + (s - w) / 2, y + (s - h) / 2, w, h);
      return;
    } catch { /* fall back to generated art */ }
  }
  drawGeneratedArt(ctx, m, x, y, s);
}

function logo(ctx, x, y, size) {
  ctx.fillStyle = LIME;
  rounded(ctx, x, y, size, size, size * 0.28);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.094;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size * 0.266, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + size * 0.69, y + size * 0.31, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.font = `800 ${size * 0.78}px ${DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('cueup', x + size * 1.28, y + size / 2 + size * 0.02);
  ctx.textBaseline = 'alphabetic';
}

/** Splits text into at most `max` lines that fit `width`, ending with an ellipsis if it had to cut. */
function wrap(ctx, text, width, max) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (ctx.measureText(last + '…').width > width && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
  kept[max - 1] = last + '…';
  return kept;
}

async function render(m, fmt) {
  const { w: W, h: H } = FORMATS[fmt];
  const story = fmt === 'story';
  await Promise.all([document.fonts.load(`800 96px ${DISPLAY}`), document.fonts.load(`600 48px ${BODY}`), document.fonts.load(`700 30px ${BODY}`)]).catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const P = 84;

  // Background: the artwork, scaled up from a tiny copy so it blurs the same way in every browser.
  const small = document.createElement('canvas');
  small.width = 24; small.height = Math.round((24 * H) / W);
  const sctx = small.getContext('2d');
  const cover = Math.max(small.width, small.height);
  await drawArt(sctx, m, (small.width - cover) / 2, (small.height - cover) / 2, cover);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.75;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, W, H);
  ctx.globalAlpha = 1;
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(11,11,15,0.35)');
  shade.addColorStop(0.45, 'rgba(11,11,15,0.55)');
  shade.addColorStop(1, 'rgba(11,11,15,0.92)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  logo(ctx, P, P, story ? 64 : 56);

  // Genre pill, top right.
  ctx.font = `700 ${story ? 30 : 27}px ${BODY}`;
  const genre = genreName(m.genre).toUpperCase();
  const gw = ctx.measureText(genre).width + 44;
  const gh = story ? 60 : 54;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rounded(ctx, W - P - gw, P + (story ? 2 : 1), gw, gh, gh / 2);
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.textBaseline = 'middle';
  ctx.fillText(genre, W - P - gw + 22, P + (story ? 2 : 1) + gh / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  // Artwork.
  const art = story ? 912 : 620;
  const ax = (W - art) / 2, ay = story ? 236 : 196;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = INK;
  rounded(ctx, ax, ay, art, art, 36);
  ctx.fill();
  ctx.restore();
  ctx.save();
  rounded(ctx, ax, ay, art, art, 36);
  ctx.clip();
  await drawArt(ctx, m, ax, ay, art);
  ctx.restore();

  // Words.
  let y = ay + art + (story ? 104 : 74);
  if (m.recordedAt) {
    ctx.font = `700 ${story ? 30 : 26}px ${BODY}`;
    ctx.fillStyle = LIME;
    const rec = `OFFICIAL RECORDING · ${m.recordedAt.venue.toUpperCase()}, ${cityName(m.recordedAt.city).toUpperCase()}`;
    ctx.fillText(wrap(ctx, rec, W - P * 2, 1)[0], P, y);
    y += story ? 104 : 84;
  }
  let size = story ? 96 : 72;
  ctx.font = `800 ${size}px ${DISPLAY}`;
  let lines = wrap(ctx, m.title, W - P * 2, 2);
  if (lines.length > 1 && ctx.measureText(lines[1]).width > W - P * 2 - 10) { size *= 0.85; ctx.font = `800 ${size}px ${DISPLAY}`; lines = wrap(ctx, m.title, W - P * 2, 2); }
  ctx.fillStyle = WHITE;
  for (const l of lines) { ctx.fillText(l, P, y); y += size * 1.05; }
  y += story ? 18 : 8;
  ctx.font = `600 ${story ? 50 : 42}px ${BODY}`;
  ctx.fillStyle = 'rgba(244,243,239,0.88)';
  ctx.fillText(m.dj?.name || '', P, y);
  y += story ? 58 : 50;
  ctx.font = `500 ${story ? 34 : 30}px ${BODY}`;
  ctx.fillStyle = 'rgba(244,243,239,0.6)';
  const where = m.recordedAt
    ? new Date(m.recordedAt.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : cityName(m.dj?.city);
  ctx.fillText([fmtDur(m.duration), m.bpm ? `${m.bpm} BPM` : '', where].filter(Boolean).join('  ·  '), P, y);

  // Waveform.
  const waveH = story ? 120 : 56;
  const waveY = H - P - (story ? 96 : 70) - waveH;
  if (waveY > y + 20) {
    const bars = story ? 72 : 60;
    const peaks = waveform(m, bars);
    const step = (W - P * 2) / bars;
    peaks.forEach((v, i) => {
      const h = Math.max(6, v * waveH);
      ctx.fillStyle = i < bars * 0.38 ? LIME : 'rgba(244,243,239,0.4)';
      rounded(ctx, P + i * step + step * 0.18, waveY + (waveH - h) / 2, step * 0.64, h, Math.min(step * 0.32, h / 2));
      ctx.fill();
    });
  }

  // Footer.
  ctx.font = `700 ${story ? 36 : 32}px ${BODY}`;
  ctx.fillStyle = WHITE;
  ctx.fillText('Listen on Cueup', P, H - P);
  ctx.font = `500 ${story ? 30 : 27}px ${BODY}`;
  ctx.fillStyle = 'rgba(244,243,239,0.6)';
  const link = `${location.host}/mix/${m.id}`;
  ctx.textAlign = 'right';
  ctx.fillText(wrap(ctx, link, W * 0.5, 1)[0], W - P, H - P);
  ctx.textAlign = 'left';
  return canvas;
}

const toBlob = canvas => new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
const fileName = (m, fmt) => `${m.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mix'}-cueup-${fmt}.png`;

/** Opens the share-card dialog for a mix. */
export async function openShareCard(m, { justUploaded = false } = {}) {
  let fmt = 'story', canvas = null;
  const canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] }));
  openModal(`<div class="modal-body card-modal">
    <h2>${justUploaded ? 'Your mix is live. Share it.' : 'Share card'}</h2>
    <p class="dim">Ready-made artwork for ${esc(m.title)}, sized for social apps.</p>
    <div class="seg card-formats" role="tablist">${Object.entries(FORMATS).map(([k, f]) => `<button type="button" role="tab" data-card-format="${k}" class="${k === fmt ? 'on' : ''}" aria-selected="${k === fmt}">${f.label}</button>`).join('')}</div>
    <p class="dim small card-hint" id="card-hint">${FORMATS[fmt].hint}</p>
    <div class="card-preview" id="card-preview"><span class="dim small">Drawing your card…</span></div>
    <div class="stack-btns">
      ${canShareFiles ? `<button class="btn primary wide" type="button" id="card-share">${icon('share')}Share to an app</button>` : ''}
      <button class="btn ${canShareFiles ? '' : 'primary'} wide" type="button" id="card-download">${icon('download')}Download image</button>
      <button class="btn ghost wide" type="button" data-share="/mix/${esc(m.id)}">${icon('link')}Copy link to the mix</button>
    </div>
  </div>`);
  const root = document.getElementById('modal');
  const preview = root.querySelector('#card-preview');

  const draw = async () => {
    preview.classList.add('busy');
    canvas = await render(m, fmt);
    const img = new Image();
    img.alt = `${FORMATS[fmt].label} card for ${m.title}`;
    img.src = canvas.toDataURL('image/png');
    preview.replaceChildren(img);
    preview.classList.remove('busy');
    preview.dataset.format = fmt;
  };

  root.querySelectorAll('[data-card-format]').forEach(b => b.addEventListener('click', () => {
    fmt = b.dataset.cardFormat;
    root.querySelectorAll('[data-card-format]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    root.querySelector('#card-hint').textContent = FORMATS[fmt].hint;
    draw();
  }));
  root.querySelector('#card-download').addEventListener('click', async () => {
    if (!canvas) return;
    const url = URL.createObjectURL(await toBlob(canvas));
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName(m, fmt) });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Image saved');
  });
  root.querySelector('#card-share')?.addEventListener('click', async () => {
    if (!canvas) return;
    const file = new File([await toBlob(canvas)], fileName(m, fmt), { type: 'image/png' });
    try { await navigator.share({ files: [file], title: m.title, text: `${m.title} by ${m.dj?.name} on Cueup`, url: `${location.origin}/mix/${m.id}` }); }
    catch { /* cancelled */ }
  });
  await draw();
}
