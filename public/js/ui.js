/* Shared templates and small UI helpers. Every function returns an HTML string; user text always goes through esc(). */
import { GENRE_INDEX, CITY_INDEX, mixArt, userArt, waveform } from './shared.js';
import { session } from './api.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- icons ---------- */

const FILLED = {
  play: '<path d="M7 4.6v14.8a1 1 0 0 0 1.52.85l12-7.4a1 1 0 0 0 0-1.7l-12-7.4A1 1 0 0 0 7 4.6z"/>',
  pause: '<rect x="6" y="4" width="4.2" height="16" rx="1.3"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.3"/>',
  next: '<path d="M4.5 5.2v13.6a.9.9 0 0 0 1.4.75L15 13v5a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v5L5.9 4.45a.9.9 0 0 0-1.4.75z"/>',
  prev: '<path d="M19.5 5.2v13.6a.9.9 0 0 1-1.4.75L9 13v5a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v5l9.1-6.55a.9.9 0 0 1 1.4.75z"/>',
  heartFill: '<path d="M12 20.3s-7.6-4.6-9.4-9.3C1.4 7.7 3.5 4.4 6.9 4.4c2 0 3.5 1.1 5.1 3 1.6-1.9 3.1-3 5.1-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.7-9.4 9.3-9.4 9.3z"/>',
};
const STROKE = {
  heart: '<path d="M12 20.3s-7.6-4.6-9.4-9.3C1.4 7.7 3.5 4.4 6.9 4.4c2 0 3.5 1.1 5.1 3 1.6-1.9 3.1-3 5.1-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.7-9.4 9.3-9.4 9.3z"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  compass: '<circle cx="12" cy="12" r="8.6"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  library: '<path d="M5 4.5v15M9.5 4.5v15M14 5l5 14.5"/>',
  search: '<circle cx="11" cy="11" r="6.4"/><path d="m16 16 4.2 4.2"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.9-6 7.5-6s6.7 2.2 7.5 6"/>',
  users: '<circle cx="9" cy="9" r="3.4"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2M16 5.8a3.4 3.4 0 0 1 0 6.4M18 14.6c1.6.7 2.7 2.4 3 4.9"/>',
  download: '<path d="M12 4.5v11M7.5 11 12 15.5 16.5 11M4.5 15v3.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  upload: '<path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9M4.5 15v3.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  comment: '<path d="M5 18.5V6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v8a1.5 1.5 0 0 1-1.5 1.5H8.5z"/>',
  share: '<path d="M12 4v11M7.5 8.5 12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/>',
  queue: '<path d="M4 6.5h16M4 11.5h16M4 16.5h9"/><path d="M16 14.5v5.5l4.5-2.75z" fill="currentColor"/>',
  vol: '<path d="M4 9.5h3.5L12 5.6v12.8l-4.5-3.9H4z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.6v12.8l-4.5-3.9H4z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  chev: '<path d="m9.5 6 6 6-6 6"/>',
  chevL: '<path d="m14.5 6-6 6 6 6"/>',
  down: '<path d="m6 9.5 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  ticket: '<path d="M4 7.5h16v3a1.8 1.8 0 0 0 0 3.6v3H4v-3a1.8 1.8 0 0 0 0-3.6z"/><path d="M14.5 8v8.6" stroke-dasharray="1.4 2.2"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.5 12h17M12 3.4c2.4 2.4 3.6 5.3 3.6 8.6s-1.2 6.2-3.6 8.6c-2.4-2.4-3.6-5.3-3.6-8.6S9.6 5.8 12 3.4z"/>',
  camera: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
  cloud: '<path d="M7 18.5a4 4 0 0 1-.6-7.95 5.5 5.5 0 0 1 10.6-1.3A4.5 4.5 0 0 1 17 18.5z"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7"/>',
  bookmark: '<path d="M7 4.5h10v15l-5-3.6-5 3.6z"/>',
  chart: '<path d="M4.5 19.5h15M7.5 16v-5M12 16V7M16.5 16v-8"/>',
  users: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M15.5 6.2a3 3 0 0 1 0 5.6M17.5 14.4c1.6.7 2.7 2.3 3 4.6"/>',
  flag: '<path d="M6 20.5V4.5M6 5h11l-2 4 2 4H6"/>',
  shield: '<path d="M12 3.5 5 6v5.5c0 4.2 3 7.6 7 9 4-1.4 7-4.8 7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="m4 7 8 6 8-6"/>',
  edit: '<path d="M4.5 19.5h4l10-10a2.8 2.8 0 0 0-4-4l-10 10z"/><path d="m13.5 6.5 4 4"/>',
  logout: '<path d="M14 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H14M10 12h10M16.5 8.5 20 12l-3.5 3.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6"/>',
  spark: '<path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>',
  shuffle: '<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.6M13 10.6c.9-2 2-3.6 3.5-3.6H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
  headphones: '<path d="M4.5 16v-3.5a7.5 7.5 0 0 1 15 0V16"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/>',
  disc: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="2.4"/><path d="M12 6.2a5.8 5.8 0 0 1 5.8 5.8"/>',
  plays: '<path d="M8 5.5v13l10-6.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
};
export function icon(n, cls = '') {
  const inner = FILLED[n]
    ? `<g fill="currentColor">${FILLED[n]}</g>`
    : `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${STROKE[n] || ''}</g>`;
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}
export const eq = () => '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';

/* ---------- formatting ---------- */

export function fmtTime(s) {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
export function fmtDur(s) {
  const m = Math.round((s || 0) / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`;
}
export const fmtCount = n => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n || 0));
export function timeAgo(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(ts).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
export const cityName = id => CITY_INDEX[id]?.name || '';
export const genreName = id => GENRE_INDEX[id]?.name || 'Mix';
export const km = n => (n == null ? '' : n < 5 ? 'In your city' : n < 1000 ? `${n} km away` : `${fmtCount(n)} km away`);

/* ---------- media ---------- */

export function cover(m, cls = '') {
  if (m.coverUrl) return `<div class="art ${cls}"><img src="${esc(m.coverUrl)}" alt="" loading="lazy"></div>`;
  const a = mixArt(m);
  const text = cls.includes('sm') ? '' : `<span class="art-title">${esc(m.title)}</span>`;
  return `<div class="art gen ${cls}" data-p="${a.p}" style="--c1:${a.c1};--c2:${a.c2};--c3:${a.c3};--x:${a.x}%;--y:${a.y}%;--ang:${a.ang}deg">${text}</div>`;
}

export function avatar(u, cls = '') {
  if (!u) return '';
  if (u.avatar) return `<span class="avatar ${cls}"><img src="${esc(u.avatar)}" alt=""></span>`;
  const a = userArt(u.id || u.handle || u.name);
  const initials = String(u.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return `<span class="avatar ${cls}" style="--c1:${a.c1};--c2:${a.c2};--c3:${a.c3}" aria-hidden="true"><span>${esc(initials)}</span></span>`;
}

// Waveform: mirrored rounded bars; the second copy is clipped to show progress.
export function wave(m, { bars = 96, comments = [], cls = '' } = {}) {
  const w = waveform(m, bars);
  const bw = 100 / bars;
  const rects = w.map((v, i) => { const h = Math.max(4, v * 100); return `<rect x="${(i * bw + bw * 0.18).toFixed(2)}" y="${((100 - h) / 2).toFixed(2)}" width="${(bw * 0.64).toFixed(2)}" height="${h.toFixed(2)}" rx="${(bw * 0.32).toFixed(2)}"/>`; }).join('');
  const svg = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${rects}</svg>`;
  const marks = comments.filter(c => c.t != null && m.duration).slice(0, 60)
    .map(c => `<span class="wave-mark" style="left:${((c.t / m.duration) * 100).toFixed(2)}%" title="${esc(c.user?.name || '')} at ${fmtTime(c.t)}: ${esc(c.text)}">${avatar(c.user, 'xs')}</span>`).join('');
  return `<div class="wave ${cls}" data-wave="${m.id}" data-duration="${m.duration}" role="slider" tabindex="0" aria-label="Seek in ${esc(m.title)}" aria-valuemin="0" aria-valuemax="${Math.round(m.duration)}" aria-valuenow="0">
    <div class="wave-base">${svg}</div><div class="wave-fill">${svg}</div><div class="wave-hover"></div>${marks ? `<div class="wave-marks">${marks}</div>` : ''}</div>`;
}

/* ---------- links & buttons ---------- */

export const userLink = u => (u ? `<a href="/u/${esc(u.handle)}">${esc(u.name)}</a>` : '');

export function likeBtn(m, cls = '') {
  const on = session.liked.has(m.id);
  return `<button class="like ${on ? 'on' : ''} ${cls}" data-like="${m.id}" aria-pressed="${on}" aria-label="${on ? 'Remove heart' : 'Heart this mix'}">${icon(on ? 'heartFill' : 'heart')}<span data-like-count="${m.id}">${fmtCount(m.likes)}</span></button>`;
}

export function followBtn(u, cls = '') {
  if (session.me && session.me.id === u.id) return '';
  const on = session.following.has(u.id);
  return `<button class="follow ${on ? 'on' : ''} ${cls}" data-follow="${esc(u.handle)}" data-user-id="${u.id}" aria-pressed="${on}">${on ? icon('check') + 'Following' : icon('plus') + 'Follow'}</button>`;
}

/* ---------- cards ---------- */

export function mixCard(m) {
  const friends = m.friends?.length ? `<div class="stack" title="Hearted by ${esc(m.friends.map(f => f.name).join(', '))}">${m.friends.map(f => avatar(f, 'xs')).join('')}<span>hearted by ${esc(m.friends[0].name)}${m.friends.length > 1 ? ` +${m.friends.length - 1}` : ''}</span></div>` : '';
  return `<article class="mcard" data-mix-id="${m.id}">
    <div class="mcard-cover" data-href="/mix/${m.id}">
      ${cover(m)}
      <a class="chip-genre" href="/genre/${m.genre}">${esc(genreName(m.genre))}</a>
      <button class="mcard-play" data-play="${m.id}" aria-label="Play ${esc(m.title)}">${icon('play')}</button>
      <div class="mcard-progress" data-progress="${m.id}"></div>
    </div>
    <a class="mcard-title" href="/mix/${m.id}">${eq()}<span>${esc(m.title)}</span></a>
    <div class="mcard-meta">${userLink(m.dj)} <span class="dim">· ${fmtDur(m.duration)}</span></div>
    ${friends || `<div class="mcard-stats">${icon('heart')}${fmtCount(m.likes)}<span class="dot-sep"></span>${icon('plays')}${fmtCount(m.plays)}</div>`}
  </article>`;
}

export function djCard(d) {
  return `<article class="dcard">
    <a class="dcard-link" href="/u/${esc(d.handle)}">${avatar(d, 'lg')}
      <span class="dcard-name">${esc(d.name)}</span>
      <span class="dcard-meta">${icon('pin')}${esc(cityName(d.city))}${d.km != null ? ` · ${km(d.km)}` : ''}</span>
    </a>
    <div class="dcard-genres">${(d.genres || []).slice(0, 2).map(g => `<a class="tag" href="/genre/${g}">${esc(genreName(g))}</a>`).join('')}</div>
    ${followBtn(d, 'sm')}
  </article>`;
}

export function personCard(p) {
  return `<article class="pcard">
    <a href="/u/${esc(p.handle)}">${avatar(p, 'md')}</a>
    <div class="pcard-main"><a href="/u/${esc(p.handle)}" class="strong">${esc(p.name)}</a><div class="dim small">${icon('pin')}${esc(cityName(p.city))}</div></div>
    ${followBtn(p, 'sm')}
  </article>`;
}

export function friendRow(x) {
  return `<div class="frow" data-mix-id="${x.mix.id}">
    <a href="/u/${esc(x.user.handle)}" class="frow-av ${x.live ? 'live' : ''}">${avatar(x.user, 'md')}</a>
    <div class="frow-main">
      <div class="frow-top"><a href="/u/${esc(x.user.handle)}" class="strong">${esc(x.user.name)}</a>${x.live ? '<span class="live-pill"><i></i>Live</span>' : `<span class="dim small">${timeAgo(x.at)}</span>`}</div>
      <a class="frow-mix" href="/mix/${x.mix.id}">${esc(x.mix.title)}</a>
      <div class="dim small">${esc(x.mix.dj?.name || '')}</div>
    </div>
    <button class="mini-play" data-play="${x.mix.id}" aria-label="Play ${esc(x.mix.title)}">${icon('play')}</button>
  </div>`;
}

const dateParts = d => { const x = new Date(d + 'T12:00:00'); return { mon: x.toLocaleDateString(undefined, { month: 'short' }), day: x.getDate(), wk: x.toLocaleDateString(undefined, { weekday: 'short' }) }; };
export function whenLabel(e) {
  const t = new Date(); t.setHours(12, 0, 0, 0);
  const d = new Date(e.date + 'T12:00:00');
  const days = Math.round((d - t) / 86400000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 7 ? d.toLocaleDateString(undefined, { weekday: 'long' }) : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return `${day} · ${e.time}`;
}

export function rsvpBtn(e, cls = '') {
  const on = session.going.has(e.id);
  return `<button class="rsvp ${on ? 'on' : ''} ${cls}" data-rsvp="${e.id}" aria-pressed="${on}">${on ? icon('check') + 'Going' : icon('plus') + 'I’m going'}</button>`;
}

export function goingLine(e) {
  const f = e.friendsGoing || [];
  const who = f.length ? `<span class="stack-av">${f.slice(0, 3).map(u => avatar(u, 'xs')).join('')}</span>${esc(f[0].name)}${f.length > 1 ? ` +${f.length - 1}` : ''} going` : `${fmtCount(e.going)} going`;
  return `<span class="going" data-going="${e.id}">${who}</span>`;
}

const eventArt = e => { const a = mixArt({ id: 'ev-' + e.id, genre: e.genre }); return `--c1:${a.c1};--c2:${a.c2};--c3:${a.c3};--x:${a.x}%;--y:${a.y}%`; };

export function eventCard(e) {
  const d = dateParts(e.date);
  return `<article class="ecard">
    <div class="ecard-top" data-href="/event/${e.id}" style="${eventArt(e)}">
      <span class="ecard-date"><span>${d.mon}</span><strong>${d.day}</strong></span>
      <a class="chip-genre" href="/genre/${e.genre}">${esc(genreName(e.genre))}</a>
      <span class="ecard-price">${esc(e.price || '')}</span>
    </div>
    <div class="ecard-body">
      <a class="ecard-title" href="/event/${e.id}">${esc(e.title)}</a>
      <div class="dim small">${esc(whenLabel(e))} · ${esc(e.venue)}</div>
      <div class="dim small">${icon('pin')}${esc(cityName(e.city))}${e.km != null && e.km < 1000 ? ` · ${km(e.km)}` : ''}</div>
      <div class="ecard-foot">${goingLine(e)}${rsvpBtn(e, 'sm')}</div>
    </div>
  </article>`;
}

export function eventRow(e) {
  const d = dateParts(e.date);
  return `<article class="erow">
    <a class="gig-date" href="/event/${e.id}"><span>${d.mon}</span><strong>${d.day}</strong><span>${d.wk}</span></a>
    <div class="erow-main">
      <a class="strong ellipsis" href="/event/${e.id}">${esc(e.title)}</a>
      <div class="dim small ellipsis">${esc(e.time)} · ${esc(e.venue)}, ${esc(cityName(e.city))}${e.km != null && e.km < 1000 ? ` · ${km(e.km)}` : ''}</div>
      <div class="dim small ellipsis">${e.lineup.map(u => esc(u.name)).join(', ')}${e.price ? ` · ${esc(e.price)}` : ''}</div>
    </div>
    <div class="erow-side">${goingLine(e)}${rsvpBtn(e, 'sm')}</div>
  </article>`;
}

export function genreTile(g, count) {
  const a = mixArt({ id: 'genre-' + g.id, genre: g.id });
  return `<a class="gtile" href="/genre/${g.id}" style="--c1:${a.c1};--c2:${a.c2};--c3:${a.c3};--x:${a.x}%;--y:${a.y}%">
    <strong>${esc(g.name)}</strong>${count != null ? `<small>${count} mixes</small>` : ''}</a>`;
}

export function rail(title, inner, { link, sub, id } = {}) {
  if (!inner) return '';
  return `<section class="rail" ${id ? `id="${id}"` : ''}>
    <header class="rail-head"><div><h2>${title}</h2>${sub ? `<p class="dim small">${sub}</p>` : ''}</div>
      <div class="rail-nav">${link ? `<a class="see-all" href="${link}">See all</a>` : ''}<button class="icon-btn sm" data-scroll="-1" aria-label="Scroll left">${icon('chevL')}</button><button class="icon-btn sm" data-scroll="1" aria-label="Scroll right">${icon('chev')}</button></div>
    </header>
    <div class="rail-row">${inner}</div>
  </section>`;
}

export const emptyState = (title, text, action = '') => `<div class="empty"><div class="empty-icon">${icon('disc')}</div><h3>${title}</h3><p>${text}</p>${action}</div>`;

/* ---------- toast & modal ---------- */

let toastTimer;
export function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = esc(msg) + (action ? ` <a class="toast-action" href="${esc(action.href)}">${esc(action.label)}</a>` : '');
  el.classList.toggle('has-action', !!action);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 6000 : 2600);
}

export function openModal(html, { onClose } = {}) {
  const root = $('#modal');
  root.innerHTML = `<div class="modal-backdrop" data-modal-close></div><div class="modal-card" role="dialog" aria-modal="true"><button class="icon-btn modal-x" data-modal-close aria-label="Close">${icon('close')}</button>${html}</div>`;
  root.classList.add('open');
  root._onClose = onClose;
  const first = root.querySelector('input, button:not(.modal-x), a[href]');
  if (first) first.focus();
}
export function closeModal() {
  const root = $('#modal');
  if (!root.classList.contains('open')) return;
  root.classList.remove('open');
  root.innerHTML = '';
  if (root._onClose) root._onClose();
}

export function requireAuth(reason) {
  // Guests can browse everything; only personal actions ask them to join.
  if (session.me) return true;
  openModal(`<div class="modal-body center">
    <div class="logo-mark big" aria-hidden="true"></div>
    <h2>${esc(reason)}</h2>
    <p class="dim">It’s free. Heart mixes, follow DJs, save events and see what your friends are into.</p>
    <div class="stack-btns">
      <a class="btn primary wide" href="/join">Create a free account</a>
      <a class="btn wide" href="/login">Log in</a>
      ${session.demo ? '<button class="btn ghost wide" data-demo="listener">Try the demo account</button>' : ''}
    </div></div>`);
  return false;
}

/* ---------- charts ---------- */

const moveBadge = m => (m === 'new' ? '<span class="move new">New</span>'
  : m > 0 ? '<span class="move up" title="Up from last week" aria-label="Up from last week">▲</span>'
  : m < 0 ? '<span class="move down" title="Down from last week" aria-label="Down from last week">▼</span>'
  : '<span class="move same" title="Same as last week" aria-label="Same as last week">–</span>');

export function chartList(top) {
  if (!top.length) return '<p class="dim">No DJs in this chart yet.</p>';
  return `<ol class="chart">${top.map(x => `<li class="chart-row" data-mix-id="${x.topMix.id}">
    <span class="chart-rank">${x.rank}</span>
    ${moveBadge(x.move)}
    <a href="/u/${esc(x.dj.handle)}" class="chart-av">${avatar(x.dj, 'md')}</a>
    <div class="chart-main">
      <a class="strong ellipsis" href="/u/${esc(x.dj.handle)}">${esc(x.dj.name)}</a>
      <div class="dim small ellipsis">${esc(cityName(x.dj.city))} · <a href="/mix/${x.topMix.id}">${esc(x.topMix.title)}</a></div>
    </div>
    <span class="chart-stat dim small">${fmtCount(x.dj.followers)} followers</span>
    <button class="mini-play" data-play="${x.topMix.id}" aria-label="Play ${esc(x.topMix.title)}">${icon('play')}</button>
    ${followBtn(x.dj, 'sm')}
  </li>`).join('')}</ol>`;
}
