/* Cueup: routing, app chrome and global interactions. */
import { api, session, setMe, refreshMe } from './api.js';
import { $, $$, icon, avatar, esc, toast, requireAuth, closeModal, fmtCount } from './ui.js';
import {
  initPlayer, player, playFrom, playList, playAt, playNext, cachedMix, toggle, seek, currentTime, nextTrack, prevTrack,
  markCurrent, queueAction, toggleQueue, openNowPlaying, closeNowPlaying, nowPlayingOpen, pause,
} from './player.js';
import * as V from './views.js';
import { viewLive, viewGoLive } from './views-live.js';
import { connect as connectLive, reconnect as reconnectLive, onLiveMessage } from './live.js';
import * as Theme from './theme.js';

/* ---------- routing ---------- */

const needUser = view => args => (session.me ? view(args) : { redirect: '/login' });
const guestOnly = view => args => (session.me ? { redirect: '/' } : view(args));

const ROUTES = [
  [/^\/$/, () => (!session.me ? V.viewLanding() : session.me.onboarded ? V.viewHome() : { redirect: '/welcome' })],
  [/^\/explore$/, V.viewExplore],
  [/^\/live$/, viewLive],
  [/^\/live\/([^/]+)$/, a => viewLive({ ...a, id: decodeURIComponent(a.m[1]) })],
  [/^\/studio\/live$/, needUser(viewGoLive)],
  [/^\/events$/, V.viewEvents],
  [/^\/plans$/, needUser(V.viewPlans)],
  [/^\/event\/([^/]+)$/, a => V.viewEvent({ ...a, id: decodeURIComponent(a.m[1]) })],
  [/^\/friends$/, V.viewFriends],
  [/^\/nearby$/, () => ({ redirect: '/events' })],
  [/^\/search$/, V.viewSearch],
  [/^\/genres$/, V.viewGenres],
  [/^\/about$/, V.viewAbout],
  [/^\/contact$/, V.viewContact],
  [/^\/terms$/, V.viewTerms],
  [/^\/privacy$/, V.viewPrivacy],
  [/^\/cookies$/, V.viewCookies],
  [/^\/copyright$/, V.viewCopyright],
  [/^\/genre\/([\w-]+)$/, a => V.viewGenre({ ...a, id: a.m[1] })],
  [/^\/mix\/([^/]+)$/, a => V.viewMix({ ...a, id: decodeURIComponent(a.m[1]) })],
  [/^\/u\/([^/]+)$/, a => V.viewProfile({ ...a, handle: decodeURIComponent(a.m[1]) })],
  [/^\/library$/, needUser(V.viewLibrary)],
  [/^\/join$/, guestOnly(V.viewJoin)],
  [/^\/login$/, guestOnly(V.viewLogin)],
  [/^\/forgot$/, guestOnly(V.viewForgot)],
  [/^\/reset$/, V.viewReset],
  [/^\/verify$/, V.viewVerify],
  [/^\/admin$/, needUser(V.viewAdmin)],
  [/^\/promoter$/, needUser(V.viewPromoter)],
  [/^\/welcome$/, needUser(V.viewWelcome)],
  [/^\/settings$/, needUser(V.viewSettings)],
  [/^\/studio$/, needUser(V.viewStudio)],
  [/^\/studio\/upload$/, needUser(V.viewUpload)],
  [/^\/studio\/profile$/, needUser(V.viewDjProfile)],
  [/^\/studio\/event\/new$/, needUser(a => V.viewEventForm({ ...a, id: null }))],
  [/^\/studio\/event\/([^/]+)$/, needUser(a => V.viewEventForm({ ...a, id: decodeURIComponent(a.m[1]) }))],
  [/^\/studio\/edit\/([^/]+)$/, needUser(a => V.viewEditMix({ ...a, id: decodeURIComponent(a.m[1]) }))],
];

const view = $('#view');
let renderSeq = 0;

export function go(href, { replace = false } = {}) {
  const url = new URL(href, location.origin);
  if (url.origin !== location.origin) { location.href = href; return; }
  if (replace) history.replaceState(null, '', url.pathname + url.search + url.hash);
  else history.pushState(null, '', url.pathname + url.search + url.hash);
  render();
}

async function render() {
  const seq = ++renderSeq;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const query = new URLSearchParams(location.search);
  closeModal();
  renderChrome();
  if (nowPlayingOpen()) closeNowPlaying();
  let found = null;
  for (const [re, fn] of ROUTES) { const m = path.match(re); if (m) { found = [fn, m]; break; } }
  view.setAttribute('aria-busy', 'true');
  view.classList.add('loading');
  let out;
  try {
    out = found ? await found[0]({ m: found[1], query }) : V.viewNotFound();
  } catch (err) {
    out = { title: 'Cueup', html: `<div class="empty"><h3>Something went wrong</h3><p>${esc(err.message)}</p><button class="btn primary" onclick="location.reload()">Try again</button></div>` };
  }
  if (seq !== renderSeq) return;
  if (out.redirect) return go(out.redirect, { replace: true });
  // Let the previous page tear down things like maps before its DOM goes away.
  for (const fn of view._cleanup || []) { try { fn(); } catch { /* already gone */ } }
  view._cleanup = [];
  view.innerHTML = out.html;
  view.classList.remove('loading');
  view.removeAttribute('aria-busy');
  document.title = out.title || 'Cueup';
  document.body.dataset.route = path.split('/')[1] || 'home';
  if (!location.hash) window.scrollTo(0, 0);
  setActiveNav(path);
  if (out.after) await out.after(view);
  markCurrent();
}

window.addEventListener('popstate', render);

function setActiveNav(path) {
  const first = path === '/' ? 'home' : path.split('/')[1];
  if (first === 'studio' && path === '/studio/live') { for (const a of $$('[data-nav]')) a.classList.remove('active'); return; }
  const key = { event: 'events', genre: 'explore', genres: 'explore' }[first] || first;
  for (const a of $$('[data-nav]')) a.classList.toggle('active', a.dataset.nav === key);
}

/* ---------- chrome ---------- */

let chromeUser;
export function renderChrome() {
  const me = session.me;
  if ((me?.id || null) !== chromeUser) { if (chromeUser !== undefined) { reconnectLive(); refreshLiveDot(); } chromeUser = me?.id || null; }
  document.body.classList.toggle('signed-in', !!me);
  $('#nav-library').hidden = !me;
  for (const a of $$('[data-nav="plans"]')) a.hidden = !me;
  $('#top-actions').innerHTML = me
    ? `${me.dj ? `<a class="btn primary sm hide-sm" href="/studio/upload">${icon('upload')}Upload</a>` : me.promoter ? `<a class="btn primary sm hide-sm" href="/studio/event/new">${icon('plus')}Post event</a>` : ''}
       <div class="menu-wrap">
         <button class="me-btn" data-menu aria-haspopup="true" aria-expanded="false" aria-label="Account menu">${avatar(me, 'sm')}</button>
         <div class="menu" id="menu" role="menu" hidden>
           <div class="menu-head">${avatar(me, 'md')}<div><strong>${esc(me.name)}</strong><div class="dim small">@${esc(me.handle)}${me.dj ? ' · DJ' : ''}</div></div></div>
           <a role="menuitem" href="/u/${esc(me.handle)}">${icon('user')}Your profile</a>
           ${me.dj ? `<a role="menuitem" href="/studio">${icon('disc')}Studio</a><a role="menuitem" href="/studio/live">${icon('camera')}Go live</a>` : ''}
           ${me.promoter ? `<a role="menuitem" href="/promoter">${icon('ticket')}Promoter dashboard</a><a role="menuitem" href="/studio/event/new">${icon('plus')}Post an event</a>` : ''}
           <a role="menuitem" href="/library">${icon('library')}Library</a>
           <a role="menuitem" href="/settings">${icon('settings')}Settings</a>
           ${me.isAdmin ? `<a role="menuitem" href="/admin">${icon('shield')}Admin</a>` : ''}
           <button role="menuitem" data-logout>${icon('logout')}Log out</button>
         </div>
       </div>`
    : `<a class="btn ghost sm" href="/login">Log in</a><a class="btn primary sm" href="/join">Join free</a>`;
  renderVerifyBanner(me);
}

// Until someone confirms their email they can listen and follow, but not post.
function renderVerifyBanner(me) {
  let bar = $('#verify-bar');
  const show = me && !me.demo && !me.emailVerified && !['/verify', '/reset'].includes(location.pathname);
  if (!show) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'verify-bar'; bar.className = 'verify-bar'; bar.setAttribute('role', 'status'); view.before(bar); }
  bar.innerHTML = `${icon('mail')}<span>Confirm your email to post. We sent a link to <b>${esc(me.email)}</b>.</span><button class="btn sm" data-resend-verify>Resend</button>`;
}

function closeMenu() {
  const m = $('#menu');
  if (m) { m.hidden = true; $('[data-menu]')?.setAttribute('aria-expanded', 'false'); }
}

/* ---------- social actions ---------- */

async function toggleLike(id) {
  if (!requireAuth('Heart this mix')) return;
  const on = !session.liked.has(id);
  on ? session.liked.add(id) : session.liked.delete(id);
  paintLikes(id, on);
  try {
    const r = await api(`/api/mixes/${id}/like`, { method: on ? 'POST' : 'DELETE' });
    for (const el of $$(`[data-like-count="${CSS.escape(id)}"]`)) el.textContent = fmtCount(r.likes);
    toast(on ? 'Added to your hearts' : 'Removed from your hearts');
  } catch (err) {
    on ? session.liked.delete(id) : session.liked.add(id);
    paintLikes(id, !on);
    toast(err.message);
  }
}
function paintLikes(id, on) {
  for (const b of $$(`[data-like="${CSS.escape(id)}"]`)) {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    b.querySelector('svg').outerHTML = icon(on ? 'heartFill' : 'heart');
  }
}

async function toggleFollow(handle, userId) {
  if (!requireAuth('Follow DJs and friends')) return;
  const on = !session.following.has(userId);
  on ? session.following.add(userId) : session.following.delete(userId);
  paintFollows(userId, on);
  try {
    await api(`/api/users/${encodeURIComponent(handle)}/follow`, { method: on ? 'POST' : 'DELETE' });
    toast(on ? 'Following' : 'Unfollowed');
  } catch (err) {
    on ? session.following.delete(userId) : session.following.add(userId);
    paintFollows(userId, !on);
    toast(err.message);
  }
}
function paintFollows(userId, on) {
  for (const b of $$(`[data-user-id="${CSS.escape(userId)}"]`)) {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    b.innerHTML = on ? icon('check') + 'Following' : icon('plus') + 'Follow';
  }
}

async function toggleRsvp(id) {
  if (!requireAuth('Save events you’re going to')) return;
  const on = !session.going.has(id);
  on ? session.going.add(id) : session.going.delete(id);
  paintRsvp(id, on);
  try {
    const r = await api(`/api/events/${id}/rsvp`, { method: on ? 'POST' : 'DELETE' });
    for (const el of $$(`strong[data-going="${CSS.escape(id)}"]`)) el.textContent = `${fmtCount(r.going)} going`;
    toast(on ? (session.me.privateGoing ? 'You’re going. Kept private, so only you can see it.' : 'You’re going. We’ve let your friends know.') : 'Removed from your plans');
  } catch (err) {
    on ? session.going.delete(id) : session.going.add(id);
    paintRsvp(id, !on);
    toast(err.message);
  }
}
function paintRsvp(id, on) {
  for (const b of $$(`[data-rsvp="${CSS.escape(id)}"]`)) {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    b.innerHTML = on ? icon('check') + 'Going' : icon('plus') + 'I’m going';
  }
}

async function share(path) {
  const url = location.origin + path;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url });
    else { await navigator.clipboard.writeText(url); toast('Link copied'); }
  } catch { /* cancelled */ }
}

async function demoLogin(as) {
  try {
    const { user } = await api('/api/demo-login', { method: 'POST', body: { as } });
    setMe(user);
    renderChrome();
    closeModal();
    toast(`Signed in as ${user.name} (demo)`);
    go({ dj: '/studio', promoter: '/promoter', admin: '/admin' }[as] || '/');
  } catch (err) { toast(err.message); }
}

async function logout() {
  if (player.engine?.playing) pause();
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  setMe(null);
  renderChrome();
  go('/');
}

async function becomePromoter() {
  if (!requireAuth('Create your promoter profile')) return;
  try {
    const { user } = await api('/api/me', { method: 'PATCH', body: { becomePromoter: true } });
    setMe(user);
    renderChrome();
    toast('You’re a promoter on Cueup now. Post your first event.');
    go('/promoter');
  } catch (err) { toast(err.message); }
}

async function toggleSaveEvent(id) {
  if (!requireAuth('Save events for later')) return;
  const on = !session.saved.has(id);
  const paint = v => { for (const b of $$(`[data-save-event="${CSS.escape(id)}"]`)) { b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); b.querySelector('span').textContent = v ? 'Saved' : 'Save'; } };
  on ? session.saved.add(id) : session.saved.delete(id);
  paint(on);
  try {
    await api(`/api/events/${id}/save`, { method: on ? 'POST' : 'DELETE' });
    toast(on ? 'Saved. Find it under Plans.' : 'Removed from saved');
  } catch (err) { on ? session.saved.delete(id) : session.saved.add(id); paint(!on); toast(err.message); }
}

async function becomeDj() {
  if (!requireAuth('Create your DJ profile')) return;
  try {
    const { user } = await api('/api/me', { method: 'PATCH', body: { becomeDj: true } });
    setMe(user);
    renderChrome();
    toast('You’re a DJ on Cueup now. Set up your profile.');
    go('/studio/profile');
  } catch (err) { toast(err.message); }
}

/* ---------- footer ---------- */

function renderFooter() {
  const year = new Date().getFullYear();
  $('#site-footer').innerHTML = `<div class="footer-inner">
    <div class="footer-brand">
      <a class="logo small" href="/"><span class="logo-mark" aria-hidden="true"></span>cueup<sup class="tm" aria-label="trademark">™</sup></a>
      <p class="dim small">The home of DJ mixes.</p>
    </div>
    <nav class="footer-cols" aria-label="Footer">
      <div><h3>Cueup</h3><a href="/about">About</a><a href="/contact">Contact</a><a href="/genres">Genres</a><a href="/events">Events</a></div>
      <div><h3>For DJs &amp; promoters</h3><a href="/join?role=dj">Join as a DJ</a><a href="/join?role=promoter">Join as a promoter</a><a href="/studio">Studio</a><a href="/studio/live">Go live</a></div>
      <div><h3>Legal</h3><a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a><a href="/cookies">Cookie Policy</a><a href="/copyright">Copyright &amp; takedowns</a></div>
    </nav>
  </div>
  <div class="footer-legal">
    <p>© ${year} Cueup. All rights reserved.</p>
    <p>Cueup and the Cueup logo are trademarks of Cueup. Other names and marks may be trademarks of their respective owners.</p>
    <p>All DJs, mixes, live streams and events in this demo are fictional.</p>
  </div>`;
}

/* ---------- live alerts ---------- */

async function refreshLiveDot() {
  try {
    const r = await api('/api/live');
    for (const a of $$('[data-nav="live"]')) a.classList.toggle('has-live', r.following.length > 0);
  } catch { /* offline */ }
}
onLiveMessage(m => {
  if (m.type !== 'following-live') return;
  toast(`${m.live.dj.name} just went live`, { href: `/live/${m.live.id}`, label: 'Watch' });
  for (const a of $$('[data-nav="live"]')) a.classList.add('has-live');
});

/* ---------- global events ---------- */

document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  const act = e.target.closest('[data-rsvp],[data-play],[data-play-all],[data-play-next],[data-seek],[data-like],[data-follow],[data-share],[data-share-card],[data-demo],[data-logout],[data-become-dj],[data-delete-comment],[data-scroll],[data-modal-close],[data-queue-jump],[data-queue-remove],[data-queue-clear],[data-menu],[data-href],[data-queue-open],[data-report],[data-resend-verify],[data-save-event],[data-become-promoter]');

  if (!e.target.closest('.menu-wrap')) closeMenu();

  // A link nested inside a clickable container wins; a button nested inside a link wins over the link.
  if (act && !(a && act !== a && act.contains(a))) {
    const d = act.dataset;
    if (d.rsvp) { e.preventDefault(); toggleRsvp(d.rsvp); return; }
    if (d.play) { e.preventDefault(); playFrom(d.play, act); return; }
    if (d.playAll) {
      let ids = d.playAll.split(',');
      if ('shuffle' in d) ids = ids.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      playList(ids.map(id => cachedMix(id) || { id }), 0);
      return;
    }
    if (d.playNext) { const m = cachedMix(d.playNext); if (m) playNext(m); return; }
    if (d.shareCard) { e.preventDefault(); const m = cachedMix(d.shareCard); if (m) import('./sharecard.js').then(x => x.openShareCard(m)); return; }
    if (d.seek) { e.preventDefault(); playAt(d.seek, +d.t); return; }
    if (d.like) { e.preventDefault(); toggleLike(d.like); return; }
    if (d.follow) { e.preventDefault(); toggleFollow(d.follow, d.userId); return; }
    if (d.share) { share(d.share); return; }
    if (d.demo) { demoLogin(d.demo); return; }
    if ('logout' in d) { logout(); return; }
    if ('becomeDj' in d) { becomeDj(); return; }
    if ('becomePromoter' in d) { becomePromoter(); return; }
    if (d.saveEvent) { e.preventDefault(); toggleSaveEvent(d.saveEvent); return; }
    if (d.deleteComment) {
      if (!confirm('Delete this comment?')) return;
      api(`/api/comments/${d.deleteComment}`, { method: 'DELETE' }).then(() => { act.closest('.comment')?.remove(); toast('Comment deleted'); }).catch(err => toast(err.message));
      return;
    }
    if (d.scroll) { const row = act.closest('.rail').querySelector('.rail-row'); row.scrollBy({ left: +d.scroll * row.clientWidth * 0.85, behavior: 'smooth' }); return; }
    if ('modalClose' in d) { closeModal(); return; }
    if ('queueJump' in d || 'queueRemove' in d || 'queueClear' in d) { e.stopPropagation(); queueAction(d); return; }
    if ('queueOpen' in d) { toggleQueue(true); return; }
    if ('menu' in d) { const m = $('#menu'); m.hidden = !m.hidden; act.setAttribute('aria-expanded', String(!m.hidden)); return; }
    if (d.href) { go(d.href); return; }
    if (d.report) { e.preventDefault(); const [kind, id] = d.report.split(':'); import('./report.js').then(x => x.openReport(kind, id)); return; }
    if ('resendVerify' in d) {
      act.disabled = true;
      api('/api/verify/resend', { method: 'POST' }).then(() => toast('Sent. Check your inbox (and spam).')).catch(err => { act.disabled = false; toast(err.message); });
      return;
    }
  }

  if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
    const href = a.getAttribute('href');
    if (!a.target && !a.hasAttribute('download') && href.startsWith('/') && !href.startsWith('/media/') && !href.startsWith('//')) {
      e.preventDefault();
      if (a.closest('#np')) closeNowPlaying();
      if (a.closest('#menu')) closeMenu();
      const url = new URL(href, location.origin);
      if (url.pathname === location.pathname && url.search === location.search && url.hash) { document.querySelector(url.hash)?.scrollIntoView({ behavior: 'smooth' }); return; }
      go(href);
    }
  }
});

// Tapping the mini player on phones opens Now Playing.
$('#player').addEventListener('click', e => {
  if (matchMedia('(max-width: 760px)').matches && !e.target.closest('button, a, .wave') && player.current) openNowPlaying();
});

// Top search: jump to the search page as you type.
const topSearch = $('#top-search');
topSearch.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); go(`/search?q=${encodeURIComponent(topSearch.value)}`); topSearch.value = ''; topSearch.blur(); }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('#modal').classList.contains('open')) return closeModal();
    if (!$('#menu')?.hidden) return closeMenu();
    if (nowPlayingOpen()) return closeNowPlaying();
    if ($('#queue').classList.contains('open')) return toggleQueue(false);
  }
  if (e.target.closest('input, textarea, select, [contenteditable]')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === ' ' && player.current && !e.target.closest('button, a')) { e.preventDefault(); toggle(); }
  else if (k === 'ArrowRight' && player.current) { e.preventDefault(); e.shiftKey ? nextTrack() : seek(currentTime() + 15); }
  else if (k === 'ArrowLeft' && player.current) { e.preventDefault(); e.shiftKey ? prevTrack() : seek(currentTime() - 15); }
  else if (k === 'l' && player.current) toggleLike(player.current.id);
  else if (k === 'm') player.toggleMute?.();
  else if (k === 'f' && player.current) nowPlayingOpen() ? closeNowPlaying() : openNowPlaying();
  else if (k === '/') { e.preventDefault(); go('/search'); }
});

/* ---------- boot ---------- */

window.cueup = { go, renderChrome, refreshMarks: markCurrent };

for (const i of $$('i[data-icon]')) i.outerHTML = icon(i.dataset.icon);
Theme.apply();
initPlayer();
renderFooter();
try { await refreshMe(); } catch { /* offline: render as a guest */ }
renderChrome();
render();
connectLive();
refreshLiveDot();
setInterval(refreshLiveDot, 120000);
