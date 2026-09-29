/* Playback: queue, player bar, waveform seeking, Now Playing view, play counts and listening presence. */
import { SynthPlayer, FilePlayer, setVolume, getAnalyser } from './engine.js';
import { api, session } from './api.js';
import { $, $$, esc, icon, eq, cover, avatar, wave, fmtTime, userLink, likeBtn, followBtn, genreName, toast } from './ui.js';

const store = {
  get(k, d) { try { const v = localStorage.getItem('cueup:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cueup:' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

export const player = {
  queue: [], qi: -1, engine: null, current: null, trackIdx: -1, comments: [],
  volume: store.get('volume', 0.85), muted: false,
  progress: store.get('progress', {}),
};

/* ---------- mix cache ---------- */

const cache = new Map();
export function remember(list) { for (const m of list || []) if (m && m.id) cache.set(m.id, { ...cache.get(m.id), ...m }); return list; }
export async function getMix(id) {
  if (cache.has(id) && cache.get(id).tracks) return cache.get(id);
  const r = await api(`/api/mixes/${encodeURIComponent(id)}`);
  remember([r.mix]);
  return cache.get(id);
}
export const cachedMix = id => cache.get(id);

/* ---------- progress (continue listening) ---------- */

function saveProgress(force) {
  const { engine: e, current: m } = player;
  if (!e || !m) return;
  const t = e.currentTime, d = m.duration || e.duration;
  if (t > 30 && t < d - 30) player.progress[m.id] = { t: Math.floor(t), at: Date.now(), mix: { id: m.id, title: m.title, genre: m.genre, duration: m.duration, dj: m.dj, coverUrl: m.coverUrl, likes: m.likes, plays: m.plays } };
  else if (force || t >= d - 30) delete player.progress[m.id];
  const entries = Object.entries(player.progress).sort((a, b) => b[1].at - a[1].at).slice(0, 20);
  player.progress = Object.fromEntries(entries);
  store.set('progress', player.progress);
}
export const continueList = () => Object.values(player.progress).sort((a, b) => b.at - a.at).map(p => ({ ...p.mix, _t: p.t }));

/* ---------- playback ---------- */

const trackAt = (m, t) => { let i = -1; (m.tracks || []).forEach((x, k) => { if (x.start <= t + 0.01) i = k; }); return i; };

async function load(mix, at = null) {
  if (player.engine) { saveProgress(); player.engine.destroy(); }
  player.current = mix;
  player.trackIdx = -1;
  player.comments = [];
  const e = mix.audioUrl ? new FilePlayer(mix.audioUrl, mix.duration) : new SynthPlayer(mix);
  e.onended = () => { saveProgress(true); next(true); };
  player.engine = e;
  const saved = player.progress[mix.id]?.t;
  const start = at != null ? at : saved && saved < mix.duration - 30 ? saved : 0;
  if (start) e.seek(start);
  renderBar();
  await play();
  api(`/api/mixes/${mix.id}/play`, { method: 'POST' }).catch(() => {});
  api(`/api/mixes/${mix.id}`).then(r => { if (player.current?.id === mix.id) { player.comments = r.comments; renderNowPlaying(); } }).catch(() => {});
}

export async function play() {
  if (!player.engine) return;
  await player.engine.play();
  syncPlayState();
  heartbeat();
}
export function pause() {
  if (!player.engine) return;
  player.engine.pause();
  saveProgress();
  syncPlayState();
  if (session.me) api('/api/presence', { method: 'POST', body: { mixId: null } }).catch(() => {});
}
export const toggle = () => (player.engine?.playing ? pause() : play());
export const isPlaying = id => !!player.engine?.playing && (!id || player.current?.id === id);

export function playList(mixes, idx = 0, at = null) {
  remember(mixes);
  player.queue = mixes.map(m => m.id);
  player.qi = idx;
  return getMix(player.queue[idx]).then(m => load(m, at)).then(renderQueue).catch(err => toast(err.message));
}

// Play a mix clicked inside a list: the rest of that list becomes the queue.
export async function playFrom(id, el) {
  if (player.current?.id === id) return toggle();
  const scope = el?.closest('.rail-row, .grid, .list, .feed, .frows');
  const ids = scope ? [...new Set($$('[data-mix-id]', scope).map(x => x.dataset.mixId))] : [id];
  const list = ids.map(x => cache.get(x) || { id: x });
  await playList(list, Math.max(0, ids.indexOf(id)));
}

export async function playAt(id, t) {
  if (player.current?.id === id) { seek(t); if (!player.engine.playing) play(); return; }
  const m = await getMix(id);
  player.queue = [id]; player.qi = 0;
  await load(m, t);
  renderQueue();
}

export function next(auto = false) {
  if (player.qi < player.queue.length - 1) {
    player.qi++;
    getMix(player.queue[player.qi]).then(m => load(m, auto ? 0 : null)).then(renderQueue);
  } else {
    pause();
    if (auto && player.engine) player.engine.seek(0);
    update();
  }
}
function prevMix() {
  if (player.qi > 0) { player.qi--; getMix(player.queue[player.qi]).then(m => load(m)).then(renderQueue); }
  else seek(0);
}
// Prev/next step through the tracklist inside a mix, then move between mixes.
export function nextTrack() {
  const m = player.current;
  if (!m) return;
  const i = trackAt(m, player.engine.currentTime);
  if (m.tracks?.length && i < m.tracks.length - 1) seek(m.tracks[i + 1].start);
  else next();
}
export function prevTrack() {
  const m = player.current;
  if (!m) return;
  const t = player.engine.currentTime, i = trackAt(m, t);
  if (m.tracks?.length && i >= 0 && t - m.tracks[i].start > 4) seek(m.tracks[i].start);
  else if (m.tracks?.length && i > 0) seek(m.tracks[i - 1].start);
  else if (t > 4) seek(0);
  else prevMix();
}
export function seek(t) {
  if (!player.engine) return;
  const d = player.current.duration || player.engine.duration;
  player.engine.seek(Math.max(0, Math.min(d - 0.5, t)));
  update();
}
export const currentTime = () => player.engine?.currentTime || 0;

export function playNext(m) {
  remember([m]);
  if (!player.current) return playList([m]);
  player.queue.splice(player.qi + 1, 0, m.id);
  renderQueue();
  toast(`“${m.title}” will play next`);
}

let beatTimer;
function heartbeat() {
  clearInterval(beatTimer);
  if (!session.me) return;
  const beat = () => { if (player.engine?.playing) api('/api/presence', { method: 'POST', body: { mixId: player.current.id } }).catch(() => {}); };
  beat();
  beatTimer = setInterval(beat, 60000);
}

/* ---------- UI ---------- */

const bar = () => $('#player');

function renderBar() {
  const m = player.current;
  if (!m) return;
  $('#pl-cover').innerHTML = cover(m, 'sm');
  $('#pl-cover').dataset.href = `/mix/${m.id}`;
  $('#pl-title').innerHTML = `<a href="/mix/${m.id}">${esc(m.title)}</a>`;
  $('#pl-wave').innerHTML = wave(m, { bars: 140, cls: 'bar' });
  $('#pl-like').innerHTML = likeBtn(m, 'compact');
  bar().classList.add('has-mix');
  document.body.classList.add('has-player');
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: m.title, artist: m.dj?.name || '', album: genreName(m.genre) + ' mix on Cueup' });
  renderNowPlaying();
  markCurrent();
  update();
}

export function syncPlayState() {
  const playing = !!player.engine?.playing;
  document.body.classList.toggle('is-playing', playing);
  for (const b of $$('[data-toggle]')) { b.innerHTML = icon(playing ? 'pause' : 'play'); b.setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
  for (const b of $$('[data-play]')) {
    const on = playing && player.current?.id === b.dataset.play;
    if (b.classList.contains('btn')) {
      if (!b.dataset.label) b.dataset.label = b.innerHTML;
      b.innerHTML = on ? icon('pause') + 'Pause' : b.dataset.label;
    } else b.innerHTML = icon(on ? 'pause' : 'play');
  }
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}

export function markCurrent() {
  const id = player.current?.id;
  for (const el of $$('[data-mix-id]')) el.classList.toggle('is-current', el.dataset.mixId === id);
  for (const el of $$('[data-progress]')) {
    const p = player.progress[el.dataset.progress];
    const m = cache.get(el.dataset.progress) || p?.mix;
    el.style.setProperty('--p', p && m ? ((p.t / m.duration) * 100).toFixed(1) + '%' : '0%');
    el.classList.toggle('show', !!p);
  }
  syncPlayState();
  update(true);
}

let scrubbing = null;
export function update(force) {
  const { engine: e, current: m } = player;
  if (!e || !m) return;
  const d = m.duration || e.duration || 1;
  const t = scrubbing ? scrubbing.t : e.currentTime;
  const frac = Math.min(1, t / d);
  for (const w of $$(`.wave[data-wave="${CSS.escape(m.id)}"]`)) { w.style.setProperty('--p', (frac * 100).toFixed(3) + '%'); w.setAttribute('aria-valuenow', Math.floor(t)); }
  for (const w of $$('.wave.active')) if (w.dataset.wave !== m.id) { w.classList.remove('active'); w.style.setProperty('--p', '0%'); }
  for (const w of $$(`.wave[data-wave="${CSS.escape(m.id)}"]`)) w.classList.add('active');
  $('#pl-cur').textContent = fmtTime(t);
  $('#pl-dur').textContent = fmtTime(d);
  $('#np-cur').textContent = fmtTime(t);
  $('#np-dur').textContent = '-' + fmtTime(d - t);
  bar().style.setProperty('--p', (frac * 100).toFixed(2) + '%');

  const i = trackAt(m, t);
  if (i !== player.trackIdx || force) {
    player.trackIdx = i;
    const tr = m.tracks?.[i];
    $('#pl-sub').innerHTML = `${userLink(m.dj)}${tr ? ` <span class="dim">·</span> <span class="now-track">${esc(tr.artist ? tr.artist + ' – ' : '')}${esc(tr.title)}</span>` : ''}`;
    $('#np-track').innerHTML = tr ? `<span class="np-label">Track ${i + 1} of ${m.tracks.length}</span>${esc(tr.artist ? tr.artist + ' – ' : '')}${esc(tr.title)}` : '';
    for (const b of $$('[data-track-idx]')) {
      const on = b.closest('[data-tracklist]')?.dataset.tracklist === m.id && +b.dataset.trackIdx === i;
      b.classList.toggle('current', on);
      if (on && b.closest('#np') && $('#np').classList.contains('open')) b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  if ($('#np').classList.contains('open')) showBubbles(t);
}

let lastSave = 0;
function loop(now) {
  if (player.engine?.playing) {
    update();
    if (now - lastSave > 5000) { lastSave = now; saveProgress(); }
  }
  if ($('#np').classList.contains('open')) drawViz();
  requestAnimationFrame(loop);
}

/* Waveform scrubbing: click or drag any waveform. */
function waveFrac(w, x) { const r = w.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); }
function bindWaves() {
  document.addEventListener('pointerdown', e => {
    const w = e.target.closest('.wave');
    if (!w || e.button !== 0 || e.target.closest('.wave-mark')) return;
    e.preventDefault();
    const id = w.dataset.wave, d = +w.dataset.duration;
    if (player.current?.id !== id) { playAt(id, waveFrac(w, e.clientX) * d); return; }
    w.setPointerCapture(e.pointerId);
    scrubbing = { t: waveFrac(w, e.clientX) * d };
    update();
    const move = ev => { scrubbing = { t: waveFrac(w, ev.clientX) * d }; update(); };
    const up = () => { w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); const t = scrubbing.t; scrubbing = null; seek(t); };
    w.addEventListener('pointermove', move);
    w.addEventListener('pointerup', up);
    w.addEventListener('pointercancel', up);
  });
  document.addEventListener('pointermove', e => {
    const w = e.target.closest('.wave');
    if (!w) return;
    const f = waveFrac(w, e.clientX);
    w.style.setProperty('--h', (f * 100).toFixed(2) + '%');
    w.querySelector('.wave-hover').dataset.time = fmtTime(f * +w.dataset.duration);
  });
  document.addEventListener('keydown', e => {
    const w = e.target.closest?.('.wave');
    if (!w || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (player.current?.id === w.dataset.wave) seek(currentTime() + (e.key === 'ArrowRight' ? 15 : -15));
  }, true);
}

/* ---------- queue ---------- */

export function renderQueue() {
  const body = $('#queue-body');
  if (!body) return;
  const cur = player.current;
  const upNext = player.queue.slice(player.qi + 1).map(id => cache.get(id)).filter(Boolean);
  const row = (m, idx) => `<div class="qrow" data-mix-id="${m.id}" ${idx >= 0 ? `data-queue-jump="${idx}"` : ''}>
      ${cover(m, 'sm')}<div class="qrow-main"><div class="strong ellipsis">${esc(m.title)}</div><div class="dim small">${esc(m.dj?.name || '')}</div></div>
      ${idx >= 0 ? `<button class="icon-btn sm" data-queue-remove="${idx}" aria-label="Remove from queue">${icon('close')}</button>` : eq()}</div>`;
  body.innerHTML = `${cur ? `<div class="qlabel">Now playing</div>${row(cur, -1)}` : ''}
    <div class="qlabel">Up next ${upNext.length ? '<button class="link" data-queue-clear>Clear</button>' : ''}</div>
    ${upNext.length ? upNext.map((m, i) => row(m, player.qi + 1 + i)).join('') : '<p class="dim small pad">Nothing queued. Use “Play next” on any mix.</p>'}`;
  markCurrent();
}
export function toggleQueue(open) {
  const q = $('#queue');
  open = open ?? !q.classList.contains('open');
  q.classList.toggle('open', open);
  q.setAttribute('aria-hidden', String(!open));
  $('#pl-queue').classList.toggle('on', open);
  if (open) renderQueue();
}
export function queueAction(d) {
  if ('queueRemove' in d) { player.queue.splice(+d.queueRemove, 1); renderQueue(); }
  else if ('queueJump' in d) { player.qi = +d.queueJump; getMix(player.queue[player.qi]).then(m => load(m)).then(renderQueue); }
  else if ('queueClear' in d) { player.queue = player.queue.slice(0, player.qi + 1); renderQueue(); }
}

/* ---------- now playing ---------- */

export function openNowPlaying() {
  if (!player.current) return;
  renderNowPlaying();
  $('#np').classList.add('open');
  $('#np').setAttribute('aria-hidden', 'false');
  document.body.classList.add('np-open');
  $('#np-close').focus();
}
export function closeNowPlaying() {
  $('#np').classList.remove('open');
  $('#np').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('np-open');
}
export const nowPlayingOpen = () => $('#np').classList.contains('open');

function renderNowPlaying() {
  const m = player.current;
  if (!m) return;
  const np = $('#np');
  const a = np.querySelector('.np-bg');
  const art = cover(m);
  a.innerHTML = art;
  $('#np-cover').innerHTML = art;
  $('#np-title').textContent = m.title;
  $('#np-dj').innerHTML = m.dj ? `${avatar(m.dj, 'sm')}${userLink(m.dj)}${followBtn(m.dj, 'sm')}` : '';
  $('#np-wave').innerHTML = wave(m, { bars: 120, comments: player.comments, cls: 'npw' });
  $('#np-actions').innerHTML = `${likeBtn(m)}<a class="ghost-btn" href="/mix/${m.id}#comments" data-np-link>${icon('comment')}Comments</a><button class="ghost-btn" data-share="/mix/${m.id}">${icon('share')}Share</button>`;
  const list = $('#np-tracks');
  list.dataset.tracklist = m.id;
  list.innerHTML = (m.tracks || []).length
    ? m.tracks.map((t, i) => `<li><button data-seek="${m.id}" data-t="${t.start}" data-track-idx="${i}"><span class="tl-n">${i + 1}</span><span class="tl-main"><span class="tl-title">${esc(t.title)}</span><span class="tl-artist">${esc(t.artist)}</span></span><span class="tl-time">${fmtTime(t.start)}</span></button></li>`).join('')
    : '<li class="dim pad">No tracklist for this mix.</li>';
  shown.clear();
  $('#np-bubbles').innerHTML = '';
  update(true);
  syncPlayState();
}

// Timestamped comments float up in Now Playing as the mix reaches them.
const shown = new Set();
function showBubbles(t) {
  const box = $('#np-bubbles');
  for (const c of player.comments) {
    if (c.t == null || shown.has(c.id) || t < c.t || t > c.t + 6) continue;
    shown.add(c.id);
    const el = document.createElement('div');
    el.className = 'bubble';
    el.innerHTML = `${avatar(c.user, 'xs')}<div><strong>${esc(c.user.name)}</strong> ${esc(c.text)}</div>`;
    box.appendChild(el);
    setTimeout(() => el.remove(), 6500);
  }
}

let freq;
function drawViz() {
  const viz = $('#np-viz'), ctx = viz.getContext('2d');
  const dpr = window.devicePixelRatio || 1, w = viz.clientWidth, h = viz.clientHeight;
  if (viz.width !== w * dpr || viz.height !== h * dpr) { viz.width = w * dpr; viz.height = h * dpr; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const an = getAnalyser();
  if (!an) return;
  if (!freq) freq = new Uint8Array(an.frequencyBinCount);
  an.getByteFrequencyData(freq);
  // Concentric rings that pulse with low, mid and high bands.
  const cx = w / 2, cy = h / 2, base = Math.min(w, h) * 0.26;
  const band = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += freq[i]; return s / (b - a) / 255; };
  const lvls = [band(1, 6), band(6, 30), band(30, 110)];
  lvls.forEach((v, k) => {
    ctx.beginPath();
    ctx.arc(cx, cy, base + k * base * 0.32 + v * base * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(200, 247, 61, ${0.08 + v * 0.35})`;
    ctx.lineWidth = 1.5 + v * 4;
    ctx.stroke();
  });
}

/* ---------- boot ---------- */

export function initPlayer() {
  const vol = $('#pl-vol');
  const applyVolume = () => {
    const v = player.muted ? 0 : player.volume;
    setVolume(v);
    vol.value = v;
    vol.style.setProperty('--fill', v * 100 + '%');
    $('#pl-mute').innerHTML = icon(v === 0 ? 'mute' : 'vol');
  };
  vol.addEventListener('input', () => { player.volume = +vol.value; player.muted = false; applyVolume(); store.set('volume', player.volume); });
  $('#pl-mute').addEventListener('click', () => { player.muted = !player.muted; applyVolume(); });
  player.toggleMute = () => { player.muted = !player.muted; applyVolume(); };
  applyVolume();

  for (const b of $$('[data-toggle]')) b.addEventListener('click', () => (player.current ? toggle() : null));
  for (const b of $$('[data-next]')) b.addEventListener('click', nextTrack);
  for (const b of $$('[data-prev]')) b.addEventListener('click', prevTrack);
  $('#pl-queue').addEventListener('click', () => toggleQueue());
  $('#queue-close').addEventListener('click', () => toggleQueue(false));
  $('#pl-expand').addEventListener('click', openNowPlaying);
  $('#np-close').addEventListener('click', closeNowPlaying);

  if ('mediaSession' in navigator) {
    const set = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch { /* unsupported */ } };
    set('play', play); set('pause', pause); set('nexttrack', nextTrack); set('previoustrack', prevTrack);
    set('seekto', d => seek(d.seekTime));
    set('seekforward', () => seek(currentTime() + 15));
    set('seekbackward', () => seek(currentTime() - 15));
  }
  window.addEventListener('pagehide', () => saveProgress());
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(); });
  bindWaves();
  requestAnimationFrame(loop);
}

