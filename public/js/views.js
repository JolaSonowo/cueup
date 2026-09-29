/* Pages. Each view fetches what it needs and returns { title, html, after? }. */
import { GENRES, GENRE_INDEX, CITIES, nearestCity, userArt } from './shared.js';
import { api, session, setMe, uploadFile } from './api.js';
import { remember, continueList, player, currentTime } from './player.js';
import {
  $, $$, esc, icon, cover, avatar, wave, fmtTime, fmtDur, fmtCount, timeAgo, cityName, genreName,
  userLink, likeBtn, followBtn, mixCard, feedCard, djCard, personCard, friendRow, gigCard, genreTile, rail, emptyState, toast,
} from './ui.js';

const hour = new Date().getHours();
const greeting = () => (hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
const firstName = n => String(n || '').split(' ')[0];

function mixRail(title, list, opts) { remember(list); return list?.length ? rail(title, list.map(mixCard).join(''), opts) : ''; }
function mixGrid(list) { remember(list); return `<div class="grid">${list.map(mixCard).join('')}</div>`; }

export function mixRows(list, { owner = false } = {}) {
  remember(list);
  return `<div class="list">${list.map(m => `
    <div class="lrow" data-mix-id="${m.id}">
      <div class="lrow-cover">${cover(m, 'sm')}<button class="lrow-play" data-play="${m.id}" aria-label="Play ${esc(m.title)}">${icon('play')}</button></div>
      <div class="lrow-main"><a class="strong ellipsis" href="/mix/${m.id}">${esc(m.title)}</a><div class="dim small ellipsis">${userLink(m.dj)} · ${esc(genreName(m.genre))}</div></div>
      <div class="lrow-stat dim small">${icon('plays')}${fmtCount(m.plays)}</div>
      <div class="lrow-stat dim small">${fmtTime(m.duration)}</div>
      ${owner ? `<a class="icon-btn sm" href="/studio/edit/${m.id}" aria-label="Edit">${icon('edit')}</a>` : likeBtn(m, 'compact')}
    </div>`).join('')}</div>`;
}

const cityOptions = sel => CITIES.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}, ${esc(c.country)}</option>`).join('');
const genreChips = (selected, max) => `<div class="chips" data-max="${max}">${GENRES.map(g => `<button type="button" class="chip ${selected.includes(g.id) ? 'on' : ''}" data-chip="${g.id}" aria-pressed="${selected.includes(g.id)}">${esc(g.name)}</button>`).join('')}</div>`;
const chipValues = root => $$('.chip.on', root).map(c => c.dataset.chip);

function bindChips(root) {
  for (const box of $$('.chips', root)) box.addEventListener('click', e => {
    const c = e.target.closest('.chip');
    if (!c) return;
    const max = +box.dataset.max || 99;
    if (!c.classList.contains('on') && $$('.chip.on', box).length >= max) return toast(`Pick up to ${max}`);
    c.classList.toggle('on');
    c.setAttribute('aria-pressed', c.classList.contains('on'));
    box.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function bindLocate(root) {
  for (const b of $$('[data-locate]', root)) b.addEventListener('click', () => {
    const sel = $(b.dataset.locate, root);
    if (!navigator.geolocation) return toast('Location isn’t available in this browser');
    b.disabled = true;
    navigator.geolocation.getCurrentPosition(p => {
      const c = nearestCity(p.coords.latitude, p.coords.longitude);
      sel.value = c.id;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      toast(`Nearest city: ${c.name}`);
      b.disabled = false;
    }, () => { toast('Couldn’t get your location'); b.disabled = false; }, { timeout: 8000 });
  });
}

const formError = (form, msg) => { const el = $('.form-error', form); el.textContent = msg; el.hidden = !msg; };

/* ---------- landing ---------- */

export async function viewLanding() {
  const ex = await api('/api/explore');
  remember(ex.trending);
  const t = ex.trending;
  const heroCards = t.slice(0, 3).map((m, i) => `<div class="hero-card c${i}" data-href="/mix/${m.id}">${cover(m)}<div class="hero-card-meta"><strong>${esc(m.title)}</strong><span>${esc(m.dj.name)}</span></div></div>`).join('');
  return {
    title: 'Cueup: DJ mixes, DJs and the parties near you',
    html: `<section class="landing-hero">
        <div class="lh-copy">
          <span class="pill">${icon('spark')} Mixes from every scene</span>
          <h1>Cue up<br>your <em>night.</em></h1>
          <p class="lede">Stream DJ mixes from every scene, follow the DJs you love, see what your friends are playing, and find DJs and parties near you.</p>
          <div class="cta-row">
            <a class="btn primary lg" href="/join">Start listening free</a>
            <a class="btn lg" href="/join?dj=1">${icon('upload')}I’m a DJ</a>
          </div>
          ${session.demo ? `<p class="demo-line">Just looking? <button class="link" data-demo="listener">Try the demo</button> or <button class="link" data-demo="dj">see the DJ Studio</button>.</p>` : ''}
        </div>
        <div class="lh-visual" aria-hidden="true">
          <div class="orbit"></div>
          ${heroCards}
          <div class="float-card fc-friend">${avatar({ id: 'x1', name: 'Tolu' }, 'sm')}<div><strong>Tolu</strong> <span class="live-pill"><i></i>Live</span><br><span class="dim small">${esc(t[0]?.title || '')}</span></div></div>
          <div class="float-card fc-near">${icon('pin')}<div><strong>${ex.djs.filter(d => d.bookable).length} DJs</strong> taking bookings<br><span class="dim small">near you, right now</span></div></div>
        </div>
      </section>
      <section class="pillars">
        <div class="pillar"><span class="pillar-icon">${icon('headphones')}</span><h3>Every mix, every scene</h3><p>Amapiano to techno, full sets with tracklists you can jump around in.</p></div>
        <div class="pillar"><span class="pillar-icon">${icon('users')}</span><h3>Listen with your people</h3><p>See what friends are playing live, what they’re hearting, and comment on the exact moment the drop hits.</p></div>
        <div class="pillar"><span class="pillar-icon">${icon('pin')}</span><h3>DJs and parties near you</h3><p>Find local DJs taking bookings, see where they’re playing next, and book them for your party.</p></div>
      </section>
      ${mixRail('Trending now', t.slice(0, 12))}
      <section class="section"><h2 class="sec-title">Find your sound</h2><div class="gtiles">${GENRES.map(g => genreTile(g, ex.genres.find(x => x.id === g.id)?.count)).join('')}</div></section>
      <section class="dj-pitch">
        <div>
          <span class="pill dark">For DJs</span>
          <h2>Your mixes, your crowd, your bookings.</h2>
          <ul class="ticks">
            <li>${icon('check')}Upload full mixes with tracklists and cover art</li>
            <li>${icon('check')}Build a following and hear from them in timestamped comments</li>
            <li>${icon('check')}Show up in “DJs near you” and get booked for parties</li>
            <li>${icon('check')}Post your upcoming sets so fans can find you</li>
          </ul>
          <a class="btn primary lg" href="/join?dj=1">Create your DJ profile</a>
        </div>
        <div class="pitch-grid">${ex.djs.slice(0, 6).map(d => `<a class="pitch-dj" href="/u/${esc(d.handle)}">${avatar(d, 'lg')}<strong>${esc(d.name)}</strong><span>${esc(cityName(d.city))}</span></a>`).join('')}</div>
      </section>
      <footer class="site-foot"><div class="logo small"><span class="logo-mark"></span>cueup</div><p class="dim small">All DJs, mixes and venues in this demo are fictional.</p></footer>`,
  };
}

/* ---------- personalised home ---------- */

export async function viewHome() {
  const me = session.me;
  const { sections } = await api('/api/home');
  const by = id => sections.find(s => s.id === id);
  const cont = continueList();
  remember(cont);
  const render = s => {
    if (s.type === 'mixes') return mixRail(s.title, s.items, { link: s.link, sub: s.subtitle });
    if (s.type === 'feed') { remember(s.items); return `<section class="section"><div class="sec-row"><h2 class="sec-title">${s.title}</h2><a class="see-all" href="/library?tab=following">Following</a></div><div class="feed">${s.items.slice(0, 4).map(feedCard).join('')}</div></section>`; }
    if (s.type === 'djs') return rail(s.title, s.items.map(djCard).join(''), { sub: s.subtitle, link: '/nearby' });
    if (s.type === 'people') return rail(s.title, s.items.map(personCard).join(''), { sub: 'Follow friends to see what they’re playing' });
    return '';
  };
  const friends = by('friends'), gigs = by('gigs');
  if (friends) remember(friends.items.map(x => x.mix));
  const order = ['for-you', 'following', 'friends-hearts', 'djs-near', 'genre', 'local', 'people', 'trending'];
  return {
    title: 'Home · Cueup',
    html: `      <header class="home-head">
        <div><div class="eyebrow">${greeting()}</div><h1>${esc(firstName(me.name))}, here’s your mix.</h1></div>
        <a class="loc-chip" href="/settings">${icon('pin')}${esc(cityName(me.city))}</a>
      </header>
      <div class="home">
      <div class="home-main">
        ${cont.length ? rail('Continue listening', cont.map(mixCard).join('')) : ''}
        ${order.map(id => by(id)).filter(Boolean).map(render).join('')}
      </div>
      <aside class="home-side">
        <section class="side-card">
          <header class="side-head"><h2>${icon('users')}Friends listening</h2></header>
          ${friends ? `<div class="frows">${friends.items.slice(0, 8).map(friendRow).join('')}</div>` : `<p class="dim small">Follow friends to see what they’re playing right now.</p><a class="btn sm" href="/search">Find friends</a>`}
        </section>
        <section class="side-card">
          <header class="side-head"><h2>${icon('calendar')}Parties near you</h2><a class="see-all" href="/nearby">All</a></header>
          ${gigs ? gigs.items.slice(0, 4).map(gigCard).join('') : '<p class="dim small">No upcoming sets nearby yet.</p>'}
        </section>
      </aside>
    </div>`,
  };
}

/* ---------- explore & genre ---------- */

export async function viewExplore() {
  const ex = await api('/api/explore');
  return {
    title: 'Explore · Cueup',
    html: `<header class="page-head"><h1>Explore</h1><p class="dim">Every scene, one place.</p></header>
      <div class="gtiles">${GENRES.map(g => genreTile(g, ex.genres.find(x => x.id === g.id)?.count)).join('')}</div>
      ${mixRail('Trending now', ex.trending)}
      ${mixRail('Fresh drops', ex.fresh)}
      ${rail('DJs to follow', ex.djs.slice(0, 16).map(djCard).join(''), { link: '/nearby' })}
      <section class="section"><div class="sec-row"><h2 class="sec-title">Upcoming parties</h2><a class="see-all" href="/nearby">Near you</a></div>
        <div class="gig-grid">${ex.gigs.map(gigCard).join('')}</div></section>`,
  };
}

export async function viewGenre({ id, query }) {
  const g = GENRE_INDEX[id];
  if (!g) return viewNotFound();
  const r = await api(`/api/genre/${id}`);
  const sort = query.get('sort') === 'new' ? 'new' : 'popular';
  const mixes = [...r.mixes].sort((a, b) => (sort === 'new' ? b.createdAt - a.createdAt : b.plays - a.plays));
  remember(mixes);
  const [c1, c2, c3] = g.colors;
  return {
    title: `${g.name} · Cueup`,
    html: `<header class="genre-hero" style="--c1:${c1};--c2:${c2};--c3:${c3}">
        <span class="pill">Genre</span><h1>${esc(g.name)}</h1><p>${esc(g.blurb)}</p>
        <div class="cta-row"><button class="btn primary" data-play-all="${mixes.map(m => m.id)}">${icon('play')}Play all</button><button class="btn glass" data-play-all="${mixes.map(m => m.id)}" data-shuffle>${icon('shuffle')}Shuffle</button></div>
      </header>
      <section class="section"><div class="sec-row"><h2 class="sec-title">${mixes.length} mixes</h2>
        <div class="seg"><a href="/genre/${id}" class="${sort === 'popular' ? 'on' : ''}">Popular</a><a href="/genre/${id}?sort=new" class="${sort === 'new' ? 'on' : ''}">Newest</a></div></div>
        ${mixGrid(mixes)}</section>
      ${rail(`${esc(g.name)} DJs`, r.djs.map(djCard).join(''))}`,
  };
}

/* ---------- mix page ---------- */

export async function viewMix({ id }) {
  const r = await api(`/api/mixes/${encodeURIComponent(id)}`).catch(e => (e.status === 404 ? null : Promise.reject(e)));
  if (!r) return viewNotFound('That mix doesn’t exist or was removed.');
  const m = r.mix, dj = r.dj;
  remember([m]);
  const own = session.me?.id === m.dj?.id;
  const comments = r.comments;
  return {
    title: `${m.title} by ${m.dj?.name} · Cueup`,
    html: `<section class="mix-hero" data-mix-id="${m.id}">
        <div class="mix-hero-bg">${cover(m)}</div>
        <div class="mix-hero-inner">
          <div class="mix-cover">${cover(m)}</div>
          <div class="mix-info">
            <div class="mix-eyebrow"><a class="tag" href="/genre/${m.genre}">${esc(genreName(m.genre))}</a><span class="dim small">${timeAgo(m.createdAt)}${m.status !== 'live' ? ' · <strong>Draft: audio still uploading</strong>' : ''}</span></div>
            <h1>${esc(m.title)}</h1>
            <div class="mix-dj">${avatar(m.dj, 'sm')}<div>${userLink(m.dj)}<div class="dim small">${esc(cityName(m.dj.city))} · ${fmtCount(dj?.followers || 0)} followers</div></div>${followBtn(m.dj, 'sm')}</div>
            <div class="mix-stats"><span>${icon('plays')}${fmtCount(m.plays)} plays</span><span>${icon('heart')}<span data-like-count="${m.id}">${fmtCount(m.likes)}</span> hearts</span><span>${icon('comment')}${fmtCount(comments.length)} comments</span><span>${fmtDur(m.duration)}${m.bpm ? ` · ${m.bpm} BPM` : ''}</span></div>
            <div class="mix-actions">
              <button class="play-xl" data-play="${m.id}" aria-label="Play">${icon('play')}</button>
              ${likeBtn(m, 'pillish')}
              <button class="btn" data-play-next="${m.id}">${icon('queue')}Play next</button>
              <button class="btn" data-share="/mix/${m.id}">${icon('share')}Share</button>
              ${own ? `<a class="btn" href="/studio/edit/${m.id}">${icon('edit')}Edit</a>` : ''}
            </div>
          </div>
        </div>
        <div class="mix-wave">${wave(m, { bars: 180, comments, cls: 'big' })}<div class="wave-times"><span>0:00</span><span>${fmtTime(m.duration)}</span></div></div>
      </section>
      <div class="mix-cols">
        <section class="section" id="comments">
          <h2 class="sec-title">Comments <span class="dim">${comments.length}</span></h2>
          ${session.me ? `<form class="composer" id="composer">
              ${avatar(session.me, 'md')}
              <div class="composer-main">
                <textarea name="text" rows="2" maxlength="500" placeholder="Say something about this mix…" required></textarea>
                <div class="composer-bar">
                  <label class="check"><input type="checkbox" name="stamp" checked><span>at <b id="stamp-time">${fmtTime(player.current?.id === m.id ? currentTime() : 0)}</b></span></label>
                  <button class="btn primary sm" type="submit">Post</button>
                </div>
              </div>
            </form>` : `<div class="composer-guest"><p>Join the conversation. Comments show up on the waveform at the moment you post them.</p><a class="btn primary sm" href="/join">Join Cueup</a><a class="btn sm" href="/login">Log in</a></div>`}
          <div class="comments" id="comment-list">${comments.length ? comments.map(c => commentHtml(c, m)).join('') : '<p class="dim">No comments yet. Be the first.</p>'}</div>
        </section>
        <aside class="mix-side">
          ${m.description ? `<section class="side-card"><h3 class="side-title">About this mix</h3><p class="prewrap">${esc(m.description)}</p></section>` : ''}
          ${m.tracks.length ? `<section class="side-card"><h3 class="side-title">Tracklist <span class="dim">${m.tracks.length}</span></h3>
            <ol class="tracklist" data-tracklist="${m.id}">${m.tracks.map((t, i) => `<li><button data-seek="${m.id}" data-t="${t.start}" data-track-idx="${i}"><span class="tl-n">${i + 1}</span><span class="tl-main"><span class="tl-title">${esc(t.title)}</span>${t.artist ? `<span class="tl-artist">${esc(t.artist)}</span>` : ''}</span><span class="tl-time">${fmtTime(t.start)}</span></button></li>`).join('')}</ol></section>` : ''}
          ${dj ? `<section class="side-card dj-mini">
            <a href="/u/${esc(dj.handle)}" class="dj-mini-top">${avatar(dj, 'md')}<div><strong>${esc(dj.name)}</strong><div class="dim small">${icon('pin')}${esc(cityName(dj.city))}</div></div></a>
            ${dj.bio ? `<p class="dim small">${esc(dj.bio)}</p>` : ''}
            <div class="cta-row">${followBtn(dj, 'sm')}${dj.bookable ? `<a class="btn sm" href="/u/${esc(dj.handle)}#book">${icon('calendar')}Book</a>` : ''}</div>
          </section>` : ''}
        </aside>
      </div>
      ${mixRail(`More from ${esc(m.dj?.name || '')}`, r.more, { link: `/u/${esc(m.dj?.handle || '')}` })}
      ${mixRail(`More ${esc(genreName(m.genre))}`, r.related, { link: `/genre/${m.genre}` })}`,
    after(root) {
      if (location.hash === '#comments') $('#comments', root)?.scrollIntoView();
      const form = $('#composer', root);
      if (!form) return;
      const stamp = $('#stamp-time', form);
      const tick = setInterval(() => { if (!document.body.contains(form)) return clearInterval(tick); if (player.current?.id === m.id) stamp.textContent = fmtTime(currentTime()); }, 500);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const text = form.text.value.trim();
        if (!text) return;
        const t = form.stamp.checked ? (player.current?.id === m.id ? Math.floor(currentTime()) : 0) : null;
        form.querySelector('button[type=submit]').disabled = true;
        try {
          const { comment } = await api(`/api/mixes/${m.id}/comments`, { method: 'POST', body: { text, t } });
          const list = $('#comment-list', root);
          if (!list.querySelector('.comment')) list.innerHTML = '';
          list.insertAdjacentHTML('afterbegin', commentHtml(comment, m));
          form.text.value = '';
          if (player.current?.id === m.id) player.comments.unshift(comment);
          toast('Comment posted');
        } catch (err) { toast(err.message); }
        form.querySelector('button[type=submit]').disabled = false;
      });
    },
  };
}

function bookingHref(links) {
  const b = links?.booking || '';
  return b.includes('@') && !b.startsWith('http') ? `mailto:${b}` : b;
}

export function commentHtml(c, m) {
  const canDelete = session.me && (session.me.id === c.userId || session.me.id === m.dj?.id);
  return `<div class="comment" data-comment="${c.id}">
    <a href="/u/${esc(c.user.handle)}">${avatar(c.user, 'md')}</a>
    <div class="comment-main">
      <div class="comment-top">${userLink(c.user)}${c.t != null ? `<button class="stamp" data-seek="${m.id}" data-t="${c.t}">at ${fmtTime(c.t)}</button>` : ''}<span class="dim small">${timeAgo(c.at)}</span>
        ${canDelete ? `<button class="icon-btn xs" data-delete-comment="${c.id}" aria-label="Delete comment">${icon('trash')}</button>` : ''}</div>
      <p>${esc(c.text)}</p>
    </div></div>`;
}

/* ---------- profiles ---------- */

export async function viewProfile({ handle }) {
  const r = await api(`/api/users/${encodeURIComponent(handle)}`).catch(e => (e.status === 404 ? null : Promise.reject(e)));
  if (!r) return viewNotFound('That profile doesn’t exist.');
  const u = r.user;
  const a = userArt(u.id);
  const links = u.dj?.links || {};
  const booking = bookingHref(links);
  const linkChips = [
    links.instagram && `<a class="lchip" href="${esc(links.instagram)}" target="_blank" rel="noopener noreferrer">${icon('camera')}Instagram</a>`,
    links.soundcloud && `<a class="lchip" href="${esc(links.soundcloud)}" target="_blank" rel="noopener noreferrer">${icon('cloud')}SoundCloud</a>`,
    links.website && `<a class="lchip" href="${esc(links.website)}" target="_blank" rel="noopener noreferrer">${icon('globe')}Website</a>`,
  ].filter(Boolean).join('');
  remember(r.mixes); remember(r.recent); remember(r.hearted);
  if (r.listening) remember([r.listening]);
  const listening = r.listening ? `<div class="listening" data-mix-id="${r.listening.id}">${cover(r.listening, 'sm')}<div><span class="live-pill"><i></i>Listening now</span><a class="strong" href="/mix/${r.listening.id}">${esc(r.listening.title)}</a><div class="dim small">${esc(r.listening.dj?.name || '')}</div></div><button class="mini-play" data-play="${r.listening.id}" aria-label="Play">${icon('play')}</button></div>` : '';
  const head = `<header class="profile-hero" style="--c1:${a.c1};--c2:${a.c2};--c3:${a.c3}">
      <div class="profile-banner"></div>
      <div class="profile-row">
        ${avatar(u, 'xl')}
        <div class="profile-id">
          <div class="profile-tags">${u.isDj ? '<span class="badge">DJ</span>' : ''}${u.followsYou ? '<span class="tag">Follows you</span>' : ''}${u.dj?.bookable ? '<span class="tag hot">Taking bookings</span>' : ''}</div>
          <h1>${esc(u.name)}</h1>
          <div class="dim">${icon('pin')}${esc(cityName(u.city))} · @${esc(u.handle)}</div>
          <div class="profile-counts"><span><b>${fmtCount(u.followers)}</b> followers</span><span><b>${fmtCount(u.followingCount)}</b> following</span>${u.isDj ? `<span><b>${r.mixes.length}</b> mixes</span>` : ''}</div>
        </div>
        <div class="profile-actions">
          ${u.own ? `<a class="btn" href="/settings">${icon('settings')}Edit profile</a>${u.isDj ? `<a class="btn primary" href="/studio">Open Studio</a>` : ''}` : followBtn(u)}
          ${!u.own && u.dj?.bookable && booking ? `<a class="btn primary" id="book" href="${esc(booking)}" ${booking.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${icon('mail')}Book ${esc(firstName(u.name))}</a>` : ''}
        </div>
      </div>
      ${linkChips ? `<div class="link-row">${linkChips}</div>` : ''}
    </header>`;

  if (u.isDj) {
    return {
      title: `${u.name} · Cueup`,
      html: `${head}
        ${listening}
        <div class="profile-cols">
          <section class="section"><h2 class="sec-title">Mixes</h2>${r.mixes.length ? mixGrid(r.mixes) : emptyState('No mixes yet', u.own ? 'Upload your first mix from the Studio.' : 'Check back soon.', u.own ? '<a class="btn primary" href="/studio/upload">Upload a mix</a>' : '')}</section>
          <aside>
            ${u.dj.bio ? `<section class="side-card"><h3 class="side-title">About</h3><p class="prewrap">${esc(u.dj.bio)}</p><div class="tags">${u.dj.genres.map(g => `<a class="tag" href="/genre/${g}">${esc(genreName(g))}</a>`).join('')}</div></section>` : ''}
            <section class="side-card"><h3 class="side-title">${icon('calendar')}Upcoming sets</h3>${u.dj.gigs.length ? u.dj.gigs.map(g => gigCard({ ...g, dj: u })).join('') : '<p class="dim small">No sets announced.</p>'}</section>
            ${u.dj.bookable && !u.own ? `<section class="side-card book-card"><h3 class="side-title">Book ${esc(u.name)}</h3><p class="dim small">Planning a party in ${esc(cityName(u.city))} or nearby? Reach out directly.</p>${booking ? `<a class="btn primary wide" href="${esc(booking)}" ${booking.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${icon('mail')}Send a booking request</a>` : ''}</section>` : ''}
          </aside>
        </div>`,
    };
  }
  return {
    title: `${u.name} · Cueup`,
    html: `${head}
      ${listening}
      ${mixRail('Recently played', r.recent)}
      ${r.hearted.length ? `<section class="section"><h2 class="sec-title">Hearted mixes</h2>${mixGrid(r.hearted)}</section>` : ''}
      ${rail('DJs they follow', r.followingDjs.map(djCard).join(''))}
      ${rail('Friends', r.friends.map(personCard).join(''))}
      ${!r.recent.length && !r.hearted.length ? emptyState('Nothing here yet', `${esc(u.name)} hasn’t played or hearted anything yet.`) : ''}`,
  };
}

/* ---------- nearby ---------- */

export async function viewNearby({ query }) {
  const city = query.get('city') || session.me?.city || 'london';
  const r = await api(`/api/nearby?city=${encodeURIComponent(city)}`);
  const bookable = r.djs.filter(d => d.bookable);
  return {
    title: 'Near you · Cueup',
    html: `<header class="page-head row">
        <div><h1>Near ${esc(cityName(r.city))}</h1><p class="dim">DJs you can book and parties coming up.</p></div>
        <div class="city-pick"><select id="near-city" aria-label="City">${cityOptions(r.city)}</select><button class="btn sm" data-locate="#near-city">${icon('pin')}Use my location</button></div>
      </header>
      <section class="section"><h2 class="sec-title">Taking bookings <span class="dim">${bookable.length}</span></h2><div class="dgrid">${bookable.map(djCard).join('')}</div></section>
      <section class="section"><h2 class="sec-title">Upcoming parties</h2>${r.gigs.length ? `<div class="gig-grid">${r.gigs.map(gigCard).join('')}</div>` : '<p class="dim">No parties announced yet.</p>'}</section>
      <section class="section"><h2 class="sec-title">More DJs nearby</h2><div class="dgrid">${r.djs.filter(d => !d.bookable).map(djCard).join('')}</div></section>`,
    after(root) {
      bindLocate(root);
      $('#near-city', root).addEventListener('change', e => window.cueup.go(`/nearby?city=${e.target.value}`));
    },
  };
}

/* ---------- search & library ---------- */

export async function viewSearch({ query }) {
  const q = query.get('q') || '';
  return {
    title: 'Search · Cueup',
    html: `<header class="page-head"><h1>Search</h1></header>
      <label class="search-big">${icon('search')}<input id="search-input" type="search" value="${esc(q)}" placeholder="Mixes, DJs, friends, tracks, cities" autocomplete="off" aria-label="Search"></label>
      <div id="search-results"></div>`,
    async after(root) {
      const input = $('#search-input', root), out = $('#search-results', root);
      let seq = 0, timer;
      const run = async () => {
        const v = input.value.trim(), my = ++seq;
        history.replaceState(null, '', v ? `/search?q=${encodeURIComponent(v)}` : '/search');
        if (!v) { out.innerHTML = `<section class="section"><h2 class="sec-title">Browse genres</h2><div class="gtiles">${GENRES.map(g => genreTile(g)).join('')}</div></section>`; return; }
        const r = await api(`/api/search?q=${encodeURIComponent(v)}`);
        if (my !== seq) return;
        remember(r.tracks.map(t => t.mix));
        out.innerHTML = !r.mixes.length && !r.djs.length && !r.people.length && !r.tracks.length
          ? emptyState('No results', `Nothing matches “${esc(v)}”.`)
          : `${r.djs.length ? rail('DJs', r.djs.map(djCard).join('')) : ''}
             ${r.mixes.length ? `<section class="section"><h2 class="sec-title">Mixes</h2>${mixRows(r.mixes)}</section>` : ''}
             ${r.people.length ? rail('People', r.people.map(personCard).join('')) : ''}
             ${r.tracks.length ? `<section class="section"><h2 class="sec-title">Tracks inside mixes</h2><div class="list">${r.tracks.map(t => `
               <div class="lrow"><div class="lrow-cover">${cover(t.mix, 'sm')}<button class="lrow-play" data-seek="${t.mix.id}" data-t="${t.start}" aria-label="Play from this track">${icon('play')}</button></div>
               <div class="lrow-main"><span class="strong ellipsis">${esc(t.artist ? t.artist + ' – ' : '')}${esc(t.title)}</span><div class="dim small ellipsis">in <a href="/mix/${t.mix.id}">${esc(t.mix.title)}</a> at ${fmtTime(t.start)}</div></div>
               <div class="lrow-stat dim small">${esc(t.mix.dj?.name || '')}</div></div>`).join('')}</div></section>` : ''}`;
        window.cueup.refreshMarks();
      };
      input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 180); });
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      run();
    },
  };
}

export async function viewLibrary({ query }) {
  const tab = ['hearted', 'following', 'history'].includes(query.get('tab')) ? query.get('tab') : 'hearted';
  const r = await api('/api/library');
  const tabs = [['hearted', 'Hearted'], ['following', 'Following'], ['history', 'History']].map(([k, l]) => `<a href="/library?tab=${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('');
  let body;
  if (tab === 'hearted') body = r.hearted.length ? mixGrid(r.hearted) : emptyState('No hearted mixes yet', 'Tap the heart on any mix to keep it here.', '<a class="btn primary" href="/explore">Explore mixes</a>');
  else if (tab === 'history') body = r.history.length ? mixRows(r.history) : emptyState('Nothing played yet', 'Mixes you play will show up here.');
  else {
    const djs = r.following.filter(u => u.isDj), people = r.following.filter(u => !u.isDj);
    body = !r.following.length ? emptyState('Not following anyone yet', 'Follow DJs to get their new mixes on your home page, and friends to see what they’re playing.', '<a class="btn primary" href="/nearby">Find DJs near you</a>')
      : `${djs.length ? `<section class="section"><h2 class="sec-title">DJs</h2><div class="dgrid">${djs.map(djCard).join('')}</div></section>` : ''}
         ${people.length ? `<section class="section"><h2 class="sec-title">Friends</h2><div class="pgrid">${people.map(personCard).join('')}</div></section>` : ''}`;
  }
  const cont = continueList();
  remember(cont);
  return {
    title: 'Library · Cueup',
    html: `<header class="page-head"><h1>Library</h1></header>
      ${cont.length ? rail('Continue listening', cont.map(mixCard).join('')) : ''}
      <nav class="tabs">${tabs}</nav>${body}`,
  };
}

/* ---------- auth & onboarding ---------- */

function demoButtons() {
  return session.demo ? `<div class="or"><span>or look around first</span></div>
    <div class="demo-row"><button class="btn wide" data-demo="listener">${icon('headphones')}Demo listener</button><button class="btn wide" data-demo="dj">${icon('disc')}Demo DJ</button></div>` : '';
}

export async function viewJoin({ query }) {
  const dj = query.get('dj') === '1';
  return {
    title: 'Join Cueup',
    html: `<div class="auth">
      <div class="auth-card">
        <div class="logo"><span class="logo-mark"></span>cueup</div>
        <h1>${dj ? 'Share your mixes with the world' : 'Create your account'}</h1>
        <p class="dim">${dj ? 'Upload mixes, grow a following and get booked for parties.' : 'Follow DJs, heart mixes and see what your friends are playing.'}</p>
        <form id="join" class="form" novalidate>
          <div class="role-pick">
            <label><input type="radio" name="role" value="listener" ${dj ? '' : 'checked'}><span>${icon('headphones')}<b>I’m here to listen</b></span></label>
            <label><input type="radio" name="role" value="dj" ${dj ? 'checked' : ''}><span>${icon('disc')}<b>I’m a DJ</b></span></label>
          </div>
          <label class="field"><span>Name</span><input name="name" autocomplete="name" maxlength="40" required></label>
          <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
          <label class="field"><span>Password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label>
          <label class="field"><span>City</span><div class="with-btn"><select name="city" id="join-city">${cityOptions('london')}</select><button type="button" class="btn sm" data-locate="#join-city">${icon('pin')}Locate</button></div><small class="dim">Used for DJs and parties near you.</small></label>
          <p class="form-error" hidden></p>
          <button class="btn primary wide lg" type="submit">Create account</button>
        </form>
        ${demoButtons()}
        <p class="dim small center">Already have an account? <a class="link" href="/login">Log in</a></p>
      </div></div>`,
    after(root) {
      bindLocate(root);
      const form = $('#join', root);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        const f = new FormData(form);
        try {
          const { user } = await api('/api/signup', { method: 'POST', body: { name: f.get('name'), email: f.get('email'), password: f.get('password'), city: f.get('city'), isDj: f.get('role') === 'dj' } });
          setMe(user);
          window.cueup.go('/welcome');
        } catch (err) { formError(form, err.message); }
      });
    },
  };
}

export async function viewLogin() {
  return {
    title: 'Log in · Cueup',
    html: `<div class="auth"><div class="auth-card">
      <div class="logo"><span class="logo-mark"></span>cueup</div>
      <h1>Welcome back</h1>
      <form id="login" class="form">
        <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-error" hidden></p>
        <button class="btn primary wide lg" type="submit">Log in</button>
      </form>
      ${demoButtons()}
      <p class="dim small center">New here? <a class="link" href="/join">Create an account</a></p>
    </div></div>`,
    after(root) {
      const form = $('#login', root);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        const f = new FormData(form);
        try {
          const { user } = await api('/api/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } });
          setMe(user);
          window.cueup.go(user.onboarded ? '/' : '/welcome');
        } catch (err) { formError(form, err.message); }
      });
    },
  };
}

export async function viewWelcome({ query }) {
  const me = session.me;
  const step = +query.get('step') || 1;
  const dots = `<div class="steps">${[1, 2, 3].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
  if (step === 1) {
    return {
      title: 'Welcome · Cueup',
      html: `<div class="onboard">${dots}<h1>What do you listen to?</h1><p class="dim">Pick at least 3. We’ll use them to pick mixes for you.</p>
        ${genreChips(me.genres, 8)}
        <div class="onboard-foot"><button class="btn primary lg" id="next" disabled>Continue</button></div></div>`,
      after(root) {
        bindChips(root);
        const btn = $('#next', root);
        const check = () => { btn.disabled = chipValues(root).length < 3; };
        root.addEventListener('change', check); check();
        btn.addEventListener('click', async () => {
          const { user } = await api('/api/me', { method: 'PATCH', body: { genres: chipValues(root) } });
          setMe(user);
          window.cueup.go('/welcome?step=2');
        });
      },
    };
  }
  const s = await api('/api/suggestions');
  if (step === 2) {
    return {
      title: 'Welcome · Cueup',
      html: `<div class="onboard wide">${dots}<h1>Follow some DJs</h1><p class="dim">Their new mixes will land on your home page. Picked from your genres and ${esc(cityName(me.city))}.</p>
        <div class="dgrid">${s.djs.map(djCard).join('')}</div>
        <div class="onboard-foot"><a class="btn lg" href="/welcome?step=3">Skip</a><a class="btn primary lg" href="/welcome?step=3">Continue</a></div></div>`,
    };
  }
  return {
    title: 'Welcome · Cueup',
    html: `<div class="onboard wide">${dots}<h1>Find your people</h1><p class="dim">Follow friends to see what they’re listening to, live.</p>
      <div class="pgrid">${s.people.map(personCard).join('')}</div>
      <div class="onboard-foot"><button class="btn primary lg" id="finish">${me.dj ? 'Set up my DJ profile' : 'Start listening'}</button></div></div>`,
    after(root) {
      $('#finish', root).addEventListener('click', async () => {
        const { user } = await api('/api/me', { method: 'PATCH', body: { onboarded: true } });
        setMe(user);
        window.cueup.go(user.dj ? '/studio/profile' : '/');
      });
    },
  };
}

export async function viewSettings() {
  const me = session.me;
  return {
    title: 'Settings · Cueup',
    html: `<header class="page-head"><h1>Settings</h1></header>
      <form id="settings" class="form narrow">
        <section class="form-card">
          <h2>Profile</h2>
          <label class="field"><span>Name</span><input name="name" value="${esc(me.name)}" maxlength="40" required></label>
          <label class="field"><span>City</span><div class="with-btn"><select name="city" id="set-city">${cityOptions(me.city)}</select><button type="button" class="btn sm" data-locate="#set-city">${icon('pin')}Locate</button></div></label>
          <div class="field"><span>Genres you like</span>${genreChips(me.genres, 8)}</div>
          <p class="form-error" hidden></p>
          <button class="btn primary" type="submit">Save changes</button>
        </section>
      </form>
      <section class="form-card narrow">
        <h2>DJ profile</h2>
        ${me.dj ? `<p class="dim">Manage your mixes, bookings and upcoming sets in the Studio.</p><div class="cta-row"><a class="btn primary" href="/studio">Open Studio</a><a class="btn" href="/studio/profile">Edit DJ profile</a></div>`
          : `<p class="dim">DJ? Turn on a DJ profile to upload mixes and get booked. You keep everything you’ve hearted and followed.</p><button class="btn primary" data-become-dj>${icon('disc')}Become a DJ</button>`}
      </section>
      <section class="form-card narrow">
        <h2>Account</h2>
        <p class="dim">Signed in as ${esc(me.email)}${me.demo ? ' (demo account)' : ''}</p>
        <button class="btn" data-logout>${icon('logout')}Log out</button>
      </section>`,
    after(root) {
      bindChips(root);
      bindLocate(root);
      const form = $('#settings', root);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        try {
          const { user } = await api('/api/me', { method: 'PATCH', body: { name: form.name.value, city: form.city.value, genres: chipValues(form) } });
          setMe(user);
          window.cueup.renderChrome();
          toast('Saved');
        } catch (err) { formError(form, err.message); }
      });
    },
  };
}

/* ---------- DJ studio ---------- */

function becomeDjView() {
  return {
    title: 'Studio · Cueup',
    html: `<div class="onboard">${emptyState('Are you a DJ?', 'Turn on a DJ profile to upload mixes, show up in “DJs near you”, and take bookings.', '<button class="btn primary lg" data-become-dj>Become a DJ</button>')}</div>`,
  };
}

export async function viewStudio() {
  if (!session.me.dj) return becomeDjView();
  const r = await api('/api/studio');
  const s = r.stats;
  const d = session.me.dj;
  const todo = [
    !d.bio && 'Add a bio',
    !d.genres.length && 'Pick your genres',
    !d.links.booking && 'Add a booking contact',
    !r.mixes.length && 'Upload your first mix',
  ].filter(Boolean);
  return {
    title: 'Studio · Cueup',
    html: `<header class="page-head row"><div><div class="eyebrow">Studio</div><h1>${esc(session.me.name)}</h1></div>
        <div class="cta-row"><a class="btn" href="/u/${esc(session.me.handle)}">View profile</a><a class="btn primary" href="/studio/upload">${icon('upload')}Upload a mix</a></div></header>
      <div class="stats">
        <div class="stat"><span>${icon('plays')}Plays</span><b>${fmtCount(s.plays)}</b></div>
        <div class="stat"><span>${icon('heart')}Hearts</span><b>${fmtCount(s.likes)}</b></div>
        <div class="stat"><span>${icon('users')}Followers</span><b>${fmtCount(s.followers)}</b></div>
        <div class="stat"><span>${icon('comment')}Comments</span><b>${fmtCount(s.comments)}</b></div>
      </div>
      ${todo.length ? `<section class="todo"><div><strong>Finish your profile</strong><p class="dim small">${todo.join(' · ')}</p></div><a class="btn sm" href="${!r.mixes.length && todo.length === 1 ? '/studio/upload' : '/studio/profile'}">Continue</a></section>` : ''}
      <div class="studio-cols">
        <section class="section"><div class="sec-row"><h2 class="sec-title">Your mixes</h2></div>
          ${r.mixes.length ? `<div class="list">${r.mixes.map(m => `
            <div class="lrow" data-mix-id="${m.id}">
              <div class="lrow-cover">${cover(m, 'sm')}${m.status === 'live' ? `<button class="lrow-play" data-play="${m.id}" aria-label="Play">${icon('play')}</button>` : ''}</div>
              <div class="lrow-main"><a class="strong ellipsis" href="/mix/${m.id}">${esc(m.title)}</a><div class="dim small">${m.status === 'live' ? `${esc(genreName(m.genre))} · ${timeAgo(m.createdAt)}` : '<span class="tag warn">Draft: audio missing</span>'}</div></div>
              <div class="lrow-stat dim small">${icon('plays')}${fmtCount(m.plays)}</div>
              <div class="lrow-stat dim small">${icon('heart')}${fmtCount(m.likes)}</div>
              <div class="lrow-stat dim small">${icon('comment')}${fmtCount(m.comments)}</div>
              <a class="icon-btn sm" href="/studio/edit/${m.id}" aria-label="Edit ${esc(m.title)}">${icon('edit')}</a>
            </div>`).join('')}</div>` : emptyState('No mixes yet', 'Upload a full mix with its tracklist and it goes live straight away.', '<a class="btn primary" href="/studio/upload">Upload your first mix</a>')}
        </section>
        <aside>
          <section class="side-card"><h3 class="side-title">Latest comments</h3>
            ${r.recentComments.length ? r.recentComments.map(c => `<div class="mini-comment">${avatar(c.user, 'xs')}<div><b>${esc(c.user.name)}</b> on <a href="/mix/${c.mixId}#comments">${esc(c.mixTitle)}</a><p>${esc(c.text)}</p><span class="dim small">${timeAgo(c.at)}</span></div></div>`).join('') : '<p class="dim small">No comments yet.</p>'}
          </section>
          <section class="side-card"><h3 class="side-title">Bookings</h3>
            <p class="dim small">${d.bookable ? `You’re shown as <b>taking bookings</b>. Requests go to ${esc(d.links.booking || 'your booking contact (not set)')}.` : 'You’re not taking bookings right now.'}</p>
            <a class="btn sm" href="/studio/profile">Edit bookings &amp; sets</a>
          </section>
        </aside>
      </div>`,
  };
}

function probeDuration(file) {
  return new Promise(res => {
    const a = new Audio(), u = URL.createObjectURL(file);
    a.preload = 'metadata';
    a.onloadedmetadata = () => { res(isFinite(a.duration) ? a.duration : 0); URL.revokeObjectURL(u); };
    a.onerror = () => { res(0); URL.revokeObjectURL(u); };
    a.src = u;
  });
}

const tracklistText = tracks => tracks.map(t => `${fmtTime(t.start)} ${t.artist ? t.artist + ' - ' : ''}${t.title}`).join('\n');

export async function viewUpload() {
  if (!session.me.dj) return becomeDjView();
  return {
    title: 'Upload a mix · Cueup',
    html: `<header class="page-head"><div class="eyebrow"><a href="/studio">Studio</a></div><h1>Upload a mix</h1></header>
      <form id="upload" class="upload-form">
        <label class="drop" id="drop">
          <input type="file" name="audio" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac" hidden>
          <span class="drop-icon">${icon('upload')}</span>
          <strong id="drop-title">Drop your mix here</strong>
          <span class="dim small" id="drop-sub">MP3, M4A, WAV, FLAC or OGG, up to 600 MB. Or click to choose a file.</span>
        </label>
        <div class="upload-grid">
          <div class="cover-pick">
            <label class="cover-drop" id="cover-drop"><input type="file" name="cover" accept="image/jpeg,image/png,image/webp" hidden><span id="cover-preview">${icon('camera')}<span>Add cover art</span><small class="dim">Optional. Square works best.</small></span></label>
          </div>
          <div class="form">
            <label class="field"><span>Title</span><input name="title" maxlength="90" required placeholder="e.g. Sunday Sessions Vol. 1"></label>
            <label class="field"><span>Genre</span><select name="genre" required><option value="">Choose a genre</option>${GENRES.map(g => `<option value="${g.id}" ${(session.me.dj.genres[0] || session.me.genres[0]) === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
            <label class="field"><span>Description</span><textarea name="description" rows="3" maxlength="1500" placeholder="Where was it recorded? What’s the vibe?"></textarea></label>
            <label class="field"><span>Tracklist</span><textarea name="tracklist" rows="7" class="mono" placeholder="0:00 Artist - Track title&#10;4:12 Artist - Next track&#10;1:02:30 Artist - Later track"></textarea><small class="dim">One track per line, starting with its time. Listeners can tap a track to jump to it.</small></label>
            <p class="form-error" hidden></p>
            <div class="progress" hidden><div class="progress-bar"><i></i></div><span class="dim small" id="progress-label">Uploading…</span></div>
            <button class="btn primary lg" type="submit" disabled id="publish">Publish mix</button>
          </div>
        </div>
      </form>`,
    after(root) {
      const form = $('#upload', root);
      const drop = $('#drop', root);
      let audio = null, duration = 0, coverFile = null;
      const setAudio = async file => {
        if (!file) return;
        if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|wav|flac|ogg|aac)$/i.test(file.name)) return toast('That doesn’t look like an audio file');
        $('#drop-title', root).textContent = file.name;
        $('#drop-sub', root).textContent = 'Reading length…';
        duration = await probeDuration(file);
        if (!duration) { $('#drop-sub', root).textContent = 'Couldn’t read this file. Try MP3 or M4A.'; audio = null; }
        else {
          audio = file;
          $('#drop-sub', root).textContent = `${fmtDur(duration)} · ${(file.size / 1048576).toFixed(1)} MB`;
          drop.classList.add('ready');
          if (!form.title.value) form.title.value = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        }
        $('#publish', root).disabled = !audio;
      };
      form.audio.addEventListener('change', () => setAudio(form.audio.files[0]));
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
      drop.addEventListener('drop', e => { e.preventDefault(); setAudio(e.dataTransfer.files[0]); });
      form.cover.addEventListener('change', () => {
        coverFile = form.cover.files[0] || null;
        if (coverFile) $('#cover-preview', root).innerHTML = `<img src="${URL.createObjectURL(coverFile)}" alt="Cover preview">`;
      });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        if (!audio) return formError(form, 'Choose an audio file first');
        const btn = $('#publish', root), prog = $('.progress', root), barEl = $('.progress-bar i', root), label = $('#progress-label', root);
        btn.disabled = true;
        prog.hidden = false;
        try {
          const { mix } = await api('/api/mixes', { method: 'POST', body: { title: form.title.value, genre: form.genre.value, description: form.description.value, tracklist: form.tracklist.value, duration } });
          if (coverFile) { label.textContent = 'Uploading cover…'; await uploadFile(`/api/mixes/${mix.id}/cover`, coverFile); }
          await uploadFile(`/api/mixes/${mix.id}/audio`, audio, p => { barEl.style.width = (p * 100).toFixed(1) + '%'; label.textContent = `Uploading mix… ${Math.round(p * 100)}%`; });
          toast('Your mix is live 🎉');
          window.cueup.go(`/mix/${mix.id}`);
        } catch (err) {
          formError(form, err.message);
          btn.disabled = false;
          prog.hidden = true;
        }
      });
    },
  };
}

export async function viewEditMix({ id }) {
  if (!session.me.dj) return becomeDjView();
  const r = await api(`/api/mixes/${encodeURIComponent(id)}`).catch(() => null);
  if (!r || r.mix.dj?.id !== session.me.id) return viewNotFound('You can only edit your own mixes.');
  const m = r.mix;
  return {
    title: `Edit ${m.title} · Cueup`,
    html: `<header class="page-head"><div class="eyebrow"><a href="/studio">Studio</a></div><h1>Edit mix</h1></header>
      <form id="edit" class="upload-grid">
        <div class="cover-pick"><label class="cover-drop"><input type="file" name="cover" accept="image/jpeg,image/png,image/webp" hidden><span id="cover-preview">${cover(m)}</span></label><small class="dim">Click to replace cover art</small></div>
        <div class="form">
          ${m.status !== 'live' ? `<div class="todo"><div><strong>This mix is a draft</strong><p class="dim small">The audio didn’t finish uploading.</p></div><label class="btn sm">Upload audio<input type="file" name="audio" accept="audio/*" hidden></label></div>` : ''}
          <label class="field"><span>Title</span><input name="title" value="${esc(m.title)}" maxlength="90" required></label>
          <label class="field"><span>Genre</span><select name="genre">${GENRES.map(g => `<option value="${g.id}" ${m.genre === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
          <label class="field"><span>Description</span><textarea name="description" rows="3" maxlength="1500">${esc(m.description || '')}</textarea></label>
          <label class="field"><span>Tracklist</span><textarea name="tracklist" rows="9" class="mono">${esc(tracklistText(m.tracks))}</textarea></label>
          <p class="form-error" hidden></p>
          <div class="cta-row"><button class="btn primary" type="submit">Save</button><a class="btn" href="/mix/${m.id}">View</a><button class="btn danger" type="button" id="delete">${icon('trash')}Delete</button></div>
        </div>
      </form>`,
    after(root) {
      const form = $('#edit', root);
      form.cover.addEventListener('change', async () => {
        const f = form.cover.files[0];
        if (!f) return;
        try { await uploadFile(`/api/mixes/${m.id}/cover`, f); $('#cover-preview', root).innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; toast('Cover updated'); }
        catch (err) { toast(err.message); }
      });
      form.audio?.addEventListener('change', async () => {
        const f = form.audio.files[0];
        if (!f) return;
        toast('Uploading audio…');
        try { await uploadFile(`/api/mixes/${m.id}/audio`, f); toast('Your mix is live'); window.cueup.go(`/mix/${m.id}`); } catch (err) { toast(err.message); }
      });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        try {
          await api(`/api/mixes/${m.id}`, { method: 'PATCH', body: { title: form.title.value, genre: form.genre.value, description: form.description.value, tracklist: form.tracklist.value } });
          toast('Saved');
          window.cueup.go(`/mix/${m.id}`);
        } catch (err) { formError(form, err.message); }
      });
      $('#delete', root).addEventListener('click', async () => {
        if (!confirm(`Delete “${m.title}”? This removes the audio, hearts and comments and can’t be undone.`)) return;
        try { await api(`/api/mixes/${m.id}`, { method: 'DELETE' }); toast('Mix deleted'); window.cueup.go('/studio'); } catch (err) { toast(err.message); }
      });
    },
  };
}

export async function viewDjProfile() {
  if (!session.me.dj) return becomeDjView();
  const d = session.me.dj;
  const gigRow = g => `<div class="gig-edit" data-gig-id="${esc(g.id || '')}">
      <input type="date" name="g-date" value="${esc(g.date || '')}" required aria-label="Date">
      <input name="g-venue" value="${esc(g.venue || '')}" placeholder="Venue" maxlength="60" aria-label="Venue">
      <select name="g-city" aria-label="City">${cityOptions(g.city || session.me.city)}</select>
      <input name="g-link" value="${esc(g.link || '')}" placeholder="Ticket link (optional)" aria-label="Ticket link">
      <button type="button" class="icon-btn sm" data-remove-gig aria-label="Remove set">${icon('close')}</button></div>`;
  return {
    title: 'DJ profile · Cueup',
    html: `<header class="page-head"><div class="eyebrow"><a href="/studio">Studio</a></div><h1>DJ profile</h1></header>
      <form id="djp" class="form narrow">
        <section class="form-card">
          <h2>About you</h2>
          <label class="field"><span>Bio</span><textarea name="bio" rows="4" maxlength="600" placeholder="Your sound, residencies, where you’ve played">${esc(d.bio)}</textarea></label>
          <div class="field"><span>Genres you play (up to 4)</span>${genreChips(d.genres, 4)}</div>
        </section>
        <section class="form-card">
          <h2>Bookings</h2>
          <label class="toggle"><input type="checkbox" name="bookable" ${d.bookable ? 'checked' : ''}><span class="toggle-ui"></span><span><b>I’m taking bookings</b><br><span class="dim small">You’ll show up as “Taking bookings” in DJs near you, with a Book button on your profile.</span></span></label>
          <label class="field"><span>Booking contact</span><input name="booking" value="${esc(d.links.booking)}" placeholder="bookings@you.com or a booking form link"></label>
        </section>
        <section class="form-card">
          <h2>Links</h2>
          <label class="field"><span>Instagram</span><input name="instagram" value="${esc(d.links.instagram)}" placeholder="https://instagram.com/…"></label>
          <label class="field"><span>SoundCloud</span><input name="soundcloud" value="${esc(d.links.soundcloud)}" placeholder="https://soundcloud.com/…"></label>
          <label class="field"><span>Website</span><input name="website" value="${esc(d.links.website)}" placeholder="https://…"></label>
        </section>
        <section class="form-card">
          <h2>Upcoming sets</h2>
          <p class="dim small">Fans near each venue will see these under “Parties near you”.</p>
          <div id="gigs">${d.gigs.map(gigRow).join('')}</div>
          <button type="button" class="btn sm" id="add-gig">${icon('plus')}Add a set</button>
        </section>
        <p class="form-error" hidden></p>
        <div class="cta-row"><button class="btn primary lg" type="submit">Save profile</button><a class="btn lg" href="/u/${esc(session.me.handle)}">View profile</a></div>
      </form>`,
    after(root) {
      bindChips(root);
      const form = $('#djp', root);
      $('#add-gig', root).addEventListener('click', () => $('#gigs', root).insertAdjacentHTML('beforeend', gigRow({})));
      root.addEventListener('click', e => { if (e.target.closest('[data-remove-gig]')) e.target.closest('.gig-edit').remove(); });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        const gigs = $$('.gig-edit', form).map(r => ({ id: r.dataset.gigId || undefined, date: $('[name=g-date]', r).value, venue: $('[name=g-venue]', r).value, city: $('[name=g-city]', r).value, link: $('[name=g-link]', r).value }));
        try {
          const { user } = await api('/api/me', { method: 'PATCH', body: { dj: {
            bio: form.bio.value, genres: chipValues(form), bookable: form.bookable.checked,
            links: { booking: form.booking.value, instagram: form.instagram.value, soundcloud: form.soundcloud.value, website: form.website.value }, gigs,
          } } });
          setMe(user);
          toast('Profile saved');
          window.cueup.go('/studio');
        } catch (err) { formError(form, err.message); }
      });
    },
  };
}

export function viewNotFound(text = 'That page doesn’t exist.') {
  return { title: 'Not found · Cueup', html: emptyState('Nothing here', esc(text), '<a class="btn primary" href="/">Go home</a>') };
}

