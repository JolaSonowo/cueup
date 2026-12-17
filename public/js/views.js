/* Pages. Each view fetches what it needs and returns { title, html, after? }. */
import { GENRES, GENRE_INDEX, CITIES, CITY_INDEX, nearestCity, userArt, mixArt } from './shared.js';
import { api, session, setMe, uploadFile, uploadResumable } from './api.js';
import { computePeaks } from './peaks.js';
import { importTracklist } from './tracklist-import.js';
import { dailyChart, rankList, bindCharts } from './charts.js';
import * as Theme from './theme.js';
import { remember, continueList, player, currentTime } from './player.js';
import {
  $, $$, esc, icon, cover, avatar, wave, fmtTime, fmtDur, fmtCount, timeAgo, cityName, genreName,
  userLink, likeBtn, followBtn, mixCard, djCard, personCard, friendRow, eventCard, eventRow, rsvpBtn, whenLabel, genreTile, rail, emptyState, toast, chartList,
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
      <div class="lrow-main"><a class="strong ellipsis" href="/mix/${m.id}">${esc(m.title)}</a><div class="dim small ellipsis">${userLink(m.dj)} · <a href="/genre/${m.genre}">${esc(genreName(m.genre))}</a></div></div>
      <div class="lrow-stat dim small">${icon('plays')}${fmtCount(m.plays)}</div>
      <div class="lrow-stat dim small">${fmtTime(m.duration)}</div>
      ${owner ? `<a class="icon-btn sm" href="/studio/edit/${m.id}" aria-label="Edit">${icon('edit')}</a>` : likeBtn(m, 'compact')}
    </div>`).join('')}</div>`;
}

/* City picker: type to search instead of scrolling a long list. The chosen city id lives in a hidden
   input (so forms and change listeners work as before); the text box shows "City, Country". */
const cityLabel = id => (CITY_INDEX[id] ? `${CITY_INDEX[id].name}, ${CITY_INDEX[id].country}` : '');
const fold = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cityPicker = (value, { id = '', name = 'city', label = 'City' } = {}) => `<div class="city-combo">
    <input type="text" class="combo-input" role="combobox" aria-label="${label}" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Start typing a city…" value="${esc(cityLabel(value))}">
    <input type="hidden" ${id ? `id="${id}"` : ''} name="${name}" value="${esc(value || '')}">
    <ul class="combo-list" role="listbox" hidden></ul>
  </div>`;

function searchCities(q) {
  q = fold(q.trim());
  if (!q) return [];
  const score = c => {
    const n = fold(c.name), k = fold(c.country);
    if (n.startsWith(q)) return 0;
    if (n.split(/[\s-]+/).some(w => w.startsWith(q))) return 1;
    if (k.startsWith(q)) return 2;
    if (n.includes(q)) return 3;
    return -1;
  };
  return CITIES.map(c => [c, score(c)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1] || a[0].name.localeCompare(b[0].name)).slice(0, 6).map(x => x[0]);
}

function setComboCity(combo, id) {
  const hidden = combo.querySelector('input[type=hidden]');
  combo.querySelector('.combo-input').value = cityLabel(id);
  if (hidden.value === id) return;
  hidden.value = id;
  hidden.dispatchEvent(new Event('change', { bubbles: true }));
}

function bindCityCombos(root) {
  for (const combo of $$('.city-combo', root)) {
    const input = $('.combo-input', combo), list = $('.combo-list', combo), hidden = combo.querySelector('input[type=hidden]');
    let items = [], active = -1;
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
    const paint = () => {
      const q = fold(input.value.trim());
      list.innerHTML = items.length
        ? items.map((c, i) => {
          const n = c.name, at = fold(n).indexOf(q);
          const hl = at >= 0 && q ? `${esc(n.slice(0, at))}<b>${esc(n.slice(at, at + q.length))}</b>${esc(n.slice(at + q.length))}` : esc(n);
          return `<li role="option" id="opt-${c.id}" data-city="${c.id}" aria-selected="${i === active}" class="${i === active ? 'on' : ''}">${icon('pin')}<span>${hl}</span><small>${esc(c.country)}</small></li>`;
        }).join('')
        : '<li class="combo-empty">No matching cities. Try another spelling or a nearby city.</li>';
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-activedescendant', active >= 0 ? `opt-${items[active].id}` : '');
    };
    const pickCity = id => { setComboCity(combo, id); close(); };
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => { items = searchCities(input.value); active = items.length ? 0 : -1; input.value.trim() ? paint() : close(); });
    input.addEventListener('keydown', e => {
      if (list.hidden && e.key !== 'Escape') return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; paint(); } }
      else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0) pickCity(items[active].id); }
      else if (e.key === 'Escape') { input.value = cityLabel(hidden.value); close(); }
    });
    // mousedown so the choice lands before the input loses focus.
    list.addEventListener('mousedown', e => { const li = e.target.closest('[data-city]'); if (li) { e.preventDefault(); pickCity(li.dataset.city); } });
    input.addEventListener('blur', () => { input.value = cityLabel(hidden.value); close(); });
  }
}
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
  bindCityCombos(root);
  for (const b of $$('[data-locate]', root)) b.addEventListener('click', () => {
    const sel = $(b.dataset.locate, root);
    if (!navigator.geolocation) return toast('Location isn’t available in this browser');
    b.disabled = true;
    navigator.geolocation.getCurrentPosition(p => {
      const c = nearestCity(p.coords.latitude, p.coords.longitude);
      const combo = sel.closest('.city-combo');
      if (combo) setComboCity(combo, c.id);
      else { sel.value = c.id; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      toast(`Nearest city: ${c.name}`);
      b.disabled = false;
    }, () => { toast('Couldn’t get your location'); b.disabled = false; }, { timeout: 8000 });
  });
}

const formError = (form, msg) => { const el = $('.form-error', form); el.textContent = msg; el.hidden = !msg; };

/* ---------- landing ---------- */

const liveCard = l => `<a class="lcard" href="/live/${esc(l.id)}">
    ${l.mix ? cover(l.mix) : '<div class="art gen" style="--c1:#c8f73d;--c2:#7b6bff;--c3:#101014"></div>'}
    <span class="lcard-top"><span class="live-pill"><i></i>Live</span><span class="lviewers">${icon('user')}${fmtCount(l.viewers)}</span></span>
    <span class="lcard-bottom">${avatar(l.dj, 'sm')}<span><strong>${esc(l.dj.name)}</strong><small>${esc(l.title)}</small></span></span>
  </a>`;

export async function viewLanding() {
  const [ex, lv] = await Promise.all([api('/api/explore'), api('/api/live')]);
  remember(ex.trending);
  const t = ex.trending;
  const heroCards = t.slice(0, 3).map((m, i) => `<div class="hero-card c${i}" data-href="/mix/${m.id}">${cover(m)}<div class="hero-card-meta"><strong>${esc(m.title)}</strong><span>${esc(m.dj.name)}</span></div></div>`).join('');
  return {
    title: 'Cueup: DJ mixes, live DJ sets and parties',
    html: `<section class="landing-hero">
        <div class="lh-copy">
          <span class="pill">${icon('disc')} The home of DJ mixes</span>
          <h1>Cue up<br>your <em>night.</em></h1>
          <p class="lede">Full DJ sets from every scene, DJs streaming live, and the parties they’re playing next.</p>
          <div class="cta-row">
            <a class="btn primary lg" href="/join">Start listening free</a>
            <a class="btn lg" href="/live"><span class="live-dot"></span>Watch DJs live</a>
          </div>
          ${session.demo ? `<p class="demo-line">Just looking? <button class="link" data-demo="listener">Try the demo</button>, no sign-up needed.</p>` : ''}
        </div>
        <div class="lh-visual" aria-hidden="true">
          <div class="orbit"></div>
          ${heroCards}
          <div class="float-card fc-near"><span class="live-dot"></span><div><strong>${lv.lives.length} DJs live</strong> right now<br><span class="dim small">${esc(lv.lives[0]?.dj.name || '')} and more</span></div></div>
        </div>
      </section>
      <section class="section"><div class="sec-row"><h2 class="sec-title">Pick a sound</h2><a class="see-all" href="/genres">All genres</a></div><div class="gtiles">${GENRES.map(g => genreTile(g, ex.genres.find(x => x.id === g.id)?.count)).join('')}</div></section>
      ${mixRail('Popular right now', t.slice(0, 12))}
      ${lv.lives.length ? rail('<span class="live-dot"></span>Live now', lv.lives.map(liveCard).join(''), { link: '/live', sub: 'DJs streaming right now. Jump in and say hi.' }) : ''}
      <section class="section"><h2 class="sec-title">One place for the whole night</h2>
        <div class="audiences">
          <article class="audience"><span class="aud-ic">${icon('headphones')}</span><h3>For listeners</h3><p class="dim">Stream full DJ sets with tracklists, watch DJs live, follow friends and see the parties they’re going to.</p><div class="cta-row"><a class="btn primary sm" href="/join">Join free</a>${session.demo ? '<button class="btn ghost sm" data-demo="listener">Try the demo</button>' : ''}</div></article>
          <article class="audience"><span class="aud-ic">${icon('disc')}</span><h3>For DJs</h3><p class="dim">Upload mixes straight from your DJ software, go live from your own setup, post your sets and grow a following.</p><div class="cta-row"><a class="btn primary sm" href="/join?role=dj">Join as a DJ</a>${session.demo ? '<button class="btn ghost sm" data-demo="dj">See the DJ demo</button>' : ''}</div></article>
          <article class="audience"><span class="aud-ic">${icon('ticket')}</span><h3>For promoters</h3><p class="dim">List your nights, book DJs from Cueup, link your tickets and see who’s going, saving and viewing.</p><div class="cta-row"><a class="btn primary sm" href="/join?role=promoter">Join as a promoter</a>${session.demo ? '<button class="btn ghost sm" data-demo="promoter">See the promoter demo</button>' : ''}</div></article>
        </div>
      </section>
`,
  };
}

/* ---------- home ---------- */

// Kept deliberately short: carry on, something new, what's on, and a way to browse.
export async function viewHome() {
  const me = session.me;
  const h = await api('/api/home');
  const cont = continueList();
  remember(cont);
  remember(h.following);
  remember(h.nights);
  const city = cityName(me.city);
  return {
    title: 'Home · Cueup',
    html: `<header class="home-head">
        <div><div class="eyebrow">${greeting()}</div><h1>Hey ${esc(firstName(me.name))}.</h1></div>
        <a class="loc-chip" href="/settings" title="Change city">${icon('pin')}${esc(city)}</a>
      </header>
      ${cont.length ? rail('Pick up where you left off', cont.map(mixCard).join('')) : ''}
      ${h.following.length ? mixRail('New from DJs you follow', h.following, { link: '/library?tab=following' })
        : `<section class="nudge">${icon('plus')}<div><strong>Follow a few DJs</strong><p class="dim small">Their new mixes will show up here.</p></div><a class="btn sm" href="/explore">Find DJs</a></section>`}
      ${mixRail('From nights you were at', h.nights, { sub: 'Official recordings of events you went to' })}
      <section class="section">
        <div class="sec-row"><h2 class="sec-title">What’s on near ${esc(city)}</h2><a class="see-all" href="/events">All events</a></div>
        ${h.events.length ? `<div class="egrid">${h.events.map(eventCard).join('')}</div>` : '<p class="dim">Nothing announced nearby yet.</p>'}
      </section>
      <section class="section"><div class="sec-row"><h2 class="sec-title">Browse by genre</h2><a class="see-all" href="/genres">All genres</a></div><div class="gtiles compact">${GENRES.map(g => genreTile(g)).join('')}</div></section>`,
  };
}

/* ---------- plans ---------- */

export async function viewPlans() {
  const { events, saved } = await api('/api/plans');
  const groups = [];
  for (const e of events) {
    const label = whenLabel(e).split(' · ')[0];
    const g = groups.at(-1);
    if (g && g.label === label) g.items.push(e); else groups.push({ label, items: [e] });
  }
  return {
    title: 'Plans · Cueup',
    html: `<header class="page-head"><h1>Your plans</h1><p class="dim">Events you’re going to, and ones you’ve saved for later.</p></header>
      ${groups.length
        ? groups.map(g => `<section class="day-group"><h2 class="day-label">${esc(g.label)}</h2><div class="erows">${g.items.map(eventRow).join('')}</div></section>`).join('')
        : emptyState('No plans yet', 'Tap “I’m going” on an event and it will show up here.', '<a class="btn primary" href="/events">Find events</a>')}
      ${saved.length ? `<section class="section"><h2 class="sec-title">${icon('bookmark')}Saved</h2><p class="dim sec-sub">Only you can see these.</p><div class="erows">${saved.map(eventRow).join('')}</div></section>` : ''}`,
  };
}

/* ---------- explore & genre ---------- */

export async function viewExplore() {
  const [ex, ch] = await Promise.all([api('/api/explore'), api('/api/charts')]);
  const city = ex.city ? cityName(ex.city) : '';
  for (const list of Object.values(ch.charts)) remember(list.map(x => x.topMix));
  const first = GENRES.find(g => ch.charts[g.id]?.length)?.id;
  return {
    title: 'Explore · Cueup',
    html: `<header class="page-head"><h1>Explore</h1><p class="dim">Every scene, one place.</p></header>
      <section class="section charts first">
        <div class="sec-row"><div><h2 class="sec-title">Top DJs this week</h2><p class="dim small">Ranked by plays, hearts, comments and new followers in the last 7 days.</p></div></div>
        <div class="chips small-chips chart-tabs" role="tablist">${GENRES.filter(g => ch.charts[g.id]?.length).map(g => `<button class="chip ${g.id === first ? 'on' : ''}" role="tab" aria-selected="${g.id === first}" data-chart="${g.id}">${esc(g.name)}</button>`).join('')}</div>
        <div id="chart-body">${first ? chartList(ch.charts[first]) : ''}</div>
        <a class="see-all chart-more" id="chart-more" href="/genre/${first}">See all ${esc(GENRE_INDEX[first]?.name || '')}</a>
      </section>
      ${rail('Music genres', GENRES.map(g => genreTile(g, ex.genres.find(x => x.id === g.id)?.count)).join(''), { link: '/genres' })}
      ${mixRail('Trending now', ex.trending)}
      ${mixRail('Fresh drops', ex.fresh)}
      ${rail('DJs to follow', (ex.djsNear.length ? ex.djsNear : ex.djs.slice(0, 16)).map(djCard).join(''), { sub: ex.djsNear.length ? `Starting with DJs around ${esc(city)}` : '' })}
      ${ex.local.length ? mixRail(`Hot in ${esc(city)}`, ex.local, { sub: 'Mixes from DJs near you' }) : ''}
      <section class="nudge big">${icon('calendar')}<div><strong>Want to hear it live?</strong><p class="dim small">${ex.upcoming} parties and events coming up.</p></div><a class="btn primary sm" href="/events">See events</a></section>`,
    after(root) {
      root.querySelector('.chart-tabs')?.addEventListener('click', e => {
        const b = e.target.closest('[data-chart]');
        if (!b) return;
        for (const c of $$('[data-chart]', root)) { c.classList.toggle('on', c === b); c.setAttribute('aria-selected', c === b); }
        $('#chart-body', root).innerHTML = chartList(ch.charts[b.dataset.chart]);
        const more = $('#chart-more', root);
        more.href = `/genre/${b.dataset.chart}`;
        more.textContent = `See all ${GENRE_INDEX[b.dataset.chart].name}`;
        window.cueup.refreshMarks();
      });
    },
  };
}

export async function viewGenres() {
  const [ex, ch] = await Promise.all([api('/api/explore'), api('/api/charts')]);
  return {
    title: 'Genres · Cueup',
    html: `<a class="back-btn" href="/explore">${icon('chevL')}Explore</a>
      <header class="page-head"><h1>Music genres</h1><p class="dim">Pick a sound. Each genre has its own mixes, top DJs and events.</p></header>
      <div class="genre-cards">${GENRES.map(g => {
        const a = mixArt({ id: 'genre-' + g.id, genre: g.id });
        const top = ch.charts[g.id] || [];
        const n = ex.genres.find(x => x.id === g.id)?.count || 0;
        return `<a class="genre-card" href="/genre/${g.id}" style="--c1:${a.c1};--c2:${a.c2};--c3:${a.c3};--x:${a.x}%;--y:${a.y}%">
          <div class="genre-card-top"><strong>${esc(g.name)}</strong><span>${n} mixes · ~${g.bpm} BPM</span></div>
          <p>${esc(g.blurb)}</p>
          ${top.length ? `<div class="genre-card-djs"><span class="stack-av">${top.slice(0, 4).map(x => avatar(x.dj, 'sm')).join('')}</span><span>Top this week: ${esc(top[0].dj.name)}${top.length > 1 ? ` and ${top.length - 1} more` : ''}</span></div>` : ''}
        </a>`;
      }).join('')}</div>`,
  };
}

export async function viewGenre({ id, query }) {
  const g = GENRE_INDEX[id];
  if (!g) return viewNotFound();
  const [r, ch] = await Promise.all([api(`/api/genre/${id}`), api(`/api/charts?genre=${id}`)]);
  remember(ch.top.map(x => x.topMix));
  const sort = query.get('sort') === 'new' ? 'new' : 'popular';
  const mixes = [...r.mixes].sort((a, b) => (sort === 'new' ? b.createdAt - a.createdAt : b.plays - a.plays));
  remember(mixes);
  const [c1, c2, c3] = g.colors;
  return {
    title: `${g.name} · Cueup`,
    html: `<a class="back-btn" href="/genres">${icon('chevL')}All genres</a>
      <header class="genre-hero" style="--c1:${c1};--c2:${c2};--c3:${c3}">
        <a class="pill pill-link" href="/genres" title="See all genres">${icon('grid')}All genres</a><h1>${esc(g.name)}</h1><p>${esc(g.blurb)}</p>
        <div class="cta-row"><button class="btn primary" data-play-all="${mixes.map(m => m.id)}">${icon('play')}Play all</button><button class="btn glass" data-play-all="${mixes.map(m => m.id)}" data-shuffle>${icon('shuffle')}Shuffle</button></div>
      </header>
      ${ch.top.length ? `<section class="section charts"><div class="sec-row"><div><h2 class="sec-title">Top ${ch.top.length} ${esc(g.name)} DJs this week</h2><p class="dim small">Updated continuously from the last 7 days of plays, hearts and follows.</p></div></div>${chartList(ch.top)}</section>` : ''}
      <section class="section"><div class="sec-row"><h2 class="sec-title">${mixes.length} mixes</h2>
        <div class="seg"><a href="/genre/${id}" class="${sort === 'popular' ? 'on' : ''}">Popular</a><a href="/genre/${id}?sort=new" class="${sort === 'new' ? 'on' : ''}">Newest</a></div></div>
        ${mixGrid(mixes)}</section>
      ${rail(`${esc(g.name)} DJs`, r.djs.map(djCard).join(''))}`,
  };
}

/* ---------- mix page ---------- */

export async function viewMix({ id, query }) {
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
            ${m.recordedAt ? `<a class="recorded" href="/event/${esc(m.recordedAt.id)}">${icon('disc')}<span>Official recording · <strong>${esc(m.recordedAt.title)}</strong>, ${esc(m.recordedAt.venue)}, ${esc(cityName(m.recordedAt.city))} · ${esc(new Date(m.recordedAt.date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }))}</span></a>` : ''}
            <div class="mix-dj">${avatar(m.dj, 'sm')}<div>${userLink(m.dj)}<div class="dim small">${esc(cityName(m.dj.city))} · ${fmtCount(dj?.followers || 0)} followers</div></div>${followBtn(m.dj, 'sm')}</div>
            <div class="mix-stats"><span>${icon('plays')}${fmtCount(m.plays)} plays</span><span>${icon('heart')}<span data-like-count="${m.id}">${fmtCount(m.likes)}</span> hearts</span><span>${icon('comment')}${fmtCount(comments.length)} comments</span><span>${fmtDur(m.duration)}${m.bpm ? ` · ${m.bpm} BPM` : ''}</span></div>
            <div class="mix-actions">
              <button class="play-xl" data-play="${m.id}" aria-label="Play">${icon('play')}</button>
              ${likeBtn(m, 'pillish')}
              <button class="btn" data-play-next="${m.id}">${icon('queue')}Play next</button>
              <button class="btn" data-share="/mix/${m.id}">${icon('share')}Share</button>
              ${m.status === 'live' ? `<button class="btn" data-share-card="${m.id}">${icon('camera')}Share card</button>` : ''}
              ${own ? `<a class="btn" href="/studio/edit/${m.id}">${icon('edit')}Edit</a>` : `<button class="icon-btn" data-report="mix:${m.id}" aria-label="Report this mix" title="Report">${icon('flag')}</button>`}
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
            <div class="cta-row">${followBtn(dj, 'sm')}</div>
          </section>` : ''}
        </aside>
      </div>
      ${mixRail(`More from ${esc(m.dj?.name || '')}`, r.more, { link: `/u/${esc(m.dj?.handle || '')}` })}
      ${mixRail(`More ${esc(genreName(m.genre))}`, r.related, { link: `/genre/${m.genre}` })}`,
    after(root) {
      if (location.hash === '#comments') $('#comments', root)?.scrollIntoView();
      // Straight after an upload, offer the promo cards.
      if (query?.get('card') && own && m.status === 'live') {
        history.replaceState(null, '', `/mix/${m.id}`);
        import('./sharecard.js').then(x => x.openShareCard(m, { justUploaded: true }));
      }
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
        ${canDelete ? `<button class="icon-btn xs" data-delete-comment="${c.id}" aria-label="Delete comment">${icon('trash')}</button>` : ''}
        ${session.me?.id !== c.userId ? `<button class="icon-btn xs comment-report" data-report="comment:${c.id}" aria-label="Report comment" title="Report">${icon('flag')}</button>` : ''}</div>
      <p>${esc(c.text)}</p>
    </div></div>`;
}

/* ---------- profiles ---------- */

export async function viewProfile({ handle }) {
  const r = await api(`/api/users/${encodeURIComponent(handle)}`).catch(e => (e.status === 404 ? null : Promise.reject(e)));
  if (!r) return viewNotFound('That profile doesn’t exist.');
  const u = r.user;
  const a = userArt(u.id);
  const links = u.dj?.links || u.promoter?.links || {};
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
          <div class="profile-tags">${u.isDj ? '<span class="badge">DJ</span>' : ''}${u.isPromoter ? '<span class="badge">Promoter</span>' : ''}${u.followsYou ? '<span class="tag">Follows you</span>' : ''}</div>
          <h1>${esc(u.name)}</h1>
          <div class="dim">${icon('pin')}${esc(cityName(u.city))} · @${esc(u.handle)}</div>
          <div class="profile-counts"><span><b>${fmtCount(u.followers)}</b> followers</span><span><b>${fmtCount(u.followingCount)}</b> following</span>${u.isDj ? `<span><b>${r.mixes.length}</b> mixes</span>` : ''}</div>
        </div>
        <div class="profile-actions">
          ${u.own ? `<a class="btn" href="/settings">${icon('settings')}Edit profile</a>${u.isDj ? `<a class="btn primary" href="/studio">Studio</a>` : ''}${u.isPromoter ? `<a class="btn primary" href="/promoter">Dashboard</a>` : ''}` : `${followBtn(u)}<button class="icon-btn" data-report="user:${u.id}" aria-label="Report ${esc(u.name)}" title="Report">${icon('flag')}</button>`}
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
            <section class="side-card"><h3 class="side-title">${icon('calendar')}Upcoming events</h3>${r.events.length ? `<div class="erows">${r.events.map(eventRow).join('')}</div>` : '<p class="dim small">Nothing announced yet.</p>'}</section>
            ${u.dj.bio ? `<section class="side-card"><h3 class="side-title">About</h3><p class="prewrap">${esc(u.dj.bio)}</p><div class="tags">${u.dj.genres.map(g => `<a class="tag" href="/genre/${g}">${esc(genreName(g))}</a>`).join('')}</div>
              ${u.dj.bookable && booking && !u.own ? `<p class="dim small book-line">${icon('mail')}Bookings: <a class="link" href="${esc(booking)}" ${booking.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>get in touch</a></p>` : ''}</section>` : ''}
          </aside>
        </div>`,
    };
  }
  if (u.promoter) {
    return {
      title: `${u.name} · Cueup`,
      html: `${head}
        ${u.promoter.bio ? `<p class="lead promoter-bio">${esc(u.promoter.bio)}</p>` : ''}
        <section class="section"><h2 class="sec-title">${icon('calendar')}Upcoming events</h2>${r.events.length ? `<div class="egrid">${r.events.map(eventCard).join('')}</div>` : emptyState('Nothing announced yet', `Follow ${esc(u.name)} to hear about their next night.`)}</section>`,
    };
  }
  return {
    title: `${u.name} · Cueup`,
    html: `${head}
      ${listening}
      ${r.goingTo.length ? `<section class="section"><h2 class="sec-title">Going to${u.own && session.me?.privateGoing ? ' <span class="private-tag">Only you can see this</span>' : ''}</h2><div class="egrid">${r.goingTo.map(eventCard).join('')}</div></section>` : ''}
      ${mixRail('Recently played', r.recent)}
      ${r.hearted.length ? `<section class="section"><h2 class="sec-title">Hearted mixes</h2>${mixGrid(r.hearted)}</section>` : ''}
      ${rail('DJs they follow', r.followingDjs.map(djCard).join(''))}
      ${!r.recent.length && !r.hearted.length && !r.goingTo.length ? emptyState('Nothing here yet', `${esc(u.name)} hasn’t played or hearted anything yet.`) : ''}`,
  };
}

/* ---------- events ---------- */

// Leaflet + heat plugin load on demand, the first time a map is shown.
let leafletReady;
function loadLeaflet() {
  if (window.L?.heatLayer) return Promise.resolve(window.L);
  if (leafletReady) return leafletReady;
  const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Map failed to load. Check your connection.')); document.head.appendChild(s); });
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  document.head.appendChild(css);
  leafletReady = script('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js')
    .then(() => script('https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js'))
    .then(() => window.L)
    .catch(err => { leafletReady = null; throw err; });
  return leafletReady;
}
function baseMap(L, el, center, zoom) {
  const map = L.map(el, { zoomControl: true, scrollWheelZoom: true, attributionControl: true }).setView(center, zoom);
  // OpenStreetMap tiles, darkened in CSS. For production traffic, switch to a keyed provider (e.g. MapTiler or Stadia).
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  }).addTo(map);
  return map;
}
const popupHtml = e => `<a class="map-pop" href="/event/${e.id}"><strong>${esc(e.title)}</strong><span>${esc(whenLabel(e))}</span><span>${esc(e.venue)} · ${esc(e.price || '')}</span><span>${fmtCount(e.going)} going</span></a>`;

const WHEN = [['', 'Upcoming'], ['week', 'This week'], ['weekend', 'This weekend'], ['month', 'This month']];

export async function viewEvents({ query }) {
  const view = query.get('view') === 'map' ? 'map' : 'list';
  const when = ['week', 'weekend', 'month'].includes(query.get('when')) ? query.get('when') : '';
  const genre = GENRE_INDEX[query.get('genre')] ? query.get('genre') : '';
  const params = new URLSearchParams({ ...(query.get('city') && { city: query.get('city') }), ...(when && { when }), ...(genre && { genre }) });
  const r = await api(`/api/events?${params}`);
  const link = changes => { const q = new URLSearchParams({ city: r.city, view, when, genre, ...changes }); for (const [k, v] of [...q]) if (!v || (k === 'view' && v === 'list')) q.delete(k); return `/events${q.toString() ? '?' + q : ''}`; };
  const near = r.events.filter(e => e.km <= 150);
  const far = r.events.filter(e => e.km > 150).sort((a, b) => a.km - b.km || a.date.localeCompare(b.date)).slice(0, 8);
  const groups = [];
  for (const e of near) {
    const label = whenLabel(e).split(' · ')[0];
    const g = groups.at(-1);
    if (g && g.label === label) g.items.push(e); else groups.push({ label, items: [e] });
  }
  return {
    title: 'Events · Cueup',
    html: `<header class="page-head row">
        <div><h1>Events</h1><p class="dim">Parties and DJ sets near ${esc(cityName(r.city))}.</p></div>
        <div class="seg view-toggle" role="tablist">
          <a href="${link({ view: 'list' })}" class="${view === 'list' ? 'on' : ''}" role="tab" aria-selected="${view === 'list'}">${icon('queue')}List</a>
          <a href="${link({ view: 'map' })}" class="${view === 'map' ? 'on' : ''}" role="tab" aria-selected="${view === 'map'}">${icon('pin')}Heatmap</a>
        </div>
      </header>
      <div class="filters">
        <div class="city-pick">${cityPicker(r.city, { id: 'ev-city' })}<button class="icon-btn sm" data-locate="#ev-city" aria-label="Use my location" title="Use my location">${icon('pin')}</button></div>
        <div class="chips small-chips">${WHEN.map(([k, l]) => `<a class="chip ${when === k ? 'on' : ''}" href="${link({ when: k })}">${l}</a>`).join('')}</div>
        <select id="ev-genre" aria-label="Genre"><option value="">All genres</option>${GENRES.map(g => `<option value="${g.id}" ${genre === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
      </div>
      ${view === 'map' ? `<div class="map-wrap">
          <div class="map" id="ev-map"><div class="map-loading dim">Loading map…</div></div>
          <aside class="map-list"><div class="map-list-head"><strong id="in-view-count"></strong><span class="dim small">in this area</span></div><div id="in-view" class="erows"></div></aside>
        </div>
        <p class="dim small map-note">Brighter areas have more people going. Zoom out to see other cities.</p>`
      : `${groups.length ? groups.map(g => `<section class="day-group"><h2 class="day-label">${esc(g.label)}</h2><div class="erows">${g.items.map(eventRow).join('')}</div></section>`).join('')
          : emptyState('Nothing on nearby', `No events near ${esc(cityName(r.city))} ${when ? 'for these dates' : 'yet'}. Try another city or date.`)}
        ${far.length ? `<section class="section"><h2 class="sec-title">Further away</h2><div class="egrid">${far.map(eventCard).join('')}</div></section>` : ''}`}`,
    async after(root) {
      bindLocate(root);
      $('#ev-city', root).addEventListener('change', e => window.cueup.go(link({ city: e.target.value })));
      $('#ev-genre', root).addEventListener('change', e => window.cueup.go(link({ genre: e.target.value })));
      if (view !== 'map') return;
      let L;
      try { L = await loadLeaflet(); } catch (err) { $('#ev-map', root).innerHTML = `<div class="map-loading dim">${esc(err.message)}</div>`; return; }
      if (!document.body.contains(root.querySelector('#ev-map'))) return;
      const here = CITY_INDEX[r.city];
      $('#ev-map', root).innerHTML = '';
      const map = baseMap(L, $('#ev-map', root), [here.lat, here.lng], 11);
      (root._cleanup ||= []).push(() => map.remove());
      L.heatLayer(r.events.map(e => [e.lat, e.lng, Math.min(1, 0.35 + e.going / 350)]), {
        radius: 46, blur: 30, maxZoom: 12, max: 0.55, minOpacity: 0.4,
        gradient: { 0.2: '#2d3bff', 0.45: '#8b7bff', 0.7: '#ff6b4a', 1: '#c8f73d' },
      }).addTo(map);
      for (const e of r.events) {
        L.circleMarker([e.lat, e.lng], { radius: 6, color: '#0b0b0f', weight: 2, fillColor: '#c8f73d', fillOpacity: 1 }).bindPopup(popupHtml(e)).addTo(map);
      }
      const list = $('#in-view', root), count = $('#in-view-count', root);
      const sync = () => {
        const b = map.getBounds();
        const inView = r.events.filter(e => b.contains([e.lat, e.lng]));
        count.textContent = `${inView.length} event${inView.length === 1 ? '' : 's'}`;
        list.innerHTML = inView.length ? inView.slice(0, 40).map(eventRow).join('') : '<p class="dim small pad">Move the map to find events.</p>';
      };
      map.on('moveend', sync);
      sync();
    },
  };
}

function icsHref(e) {
  const clean = s => String(s || '').replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const start = e.date.replace(/-/g, '') + 'T' + e.time.replace(':', '') + '00';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cueup//EN', 'BEGIN:VEVENT', `UID:${e.id}@cueup`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART:${start}`, 'DURATION:PT5H',
    `SUMMARY:${clean(e.title)}`, `LOCATION:${clean(`${e.venue}, ${cityName(e.city)}`)}`, `DESCRIPTION:${clean(e.description)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
}

export async function viewEvent({ id }) {
  const r = await api(`/api/events/${encodeURIComponent(id)}`).catch(e => (e.status === 404 ? null : Promise.reject(e)));
  if (!r) return viewNotFound('That event doesn’t exist or was cancelled.');
  const e = r.event;
  const d = new Date(e.date + 'T12:00:00');
  const a = mixArt({ id: 'ev-' + e.id, genre: e.genre });
  return {
    title: `${e.title} · Cueup`,
    html: `<section class="event-hero" style="--c1:${a.c1};--c2:${a.c2};--c3:${a.c3};--x:${a.x}%;--y:${a.y}%">
        <div class="event-hero-inner">
          <div class="gig-date big"><span>${d.toLocaleDateString(undefined, { month: 'short' })}</span><strong>${d.getDate()}</strong><span>${d.toLocaleDateString(undefined, { weekday: 'short' })}</span></div>
          <div>
            <div class="mix-eyebrow"><a class="tag" href="/genre/${e.genre}">${esc(genreName(e.genre))}</a>${e.price ? `<span class="tag">${esc(e.price)}</span>` : ''}</div>
            <h1>${esc(e.title)}</h1>
            <p class="event-meta">${icon('calendar')}${esc(whenLabel(e))}<span class="sep">·</span>${icon('pin')}${esc(e.venue)}, ${esc(cityName(e.city))}</p>
            ${e.host ? `<p class="hosted-by dim">Hosted by <a class="link" href="/u/${esc(e.host.handle)}">${esc(e.host.name)}</a>${e.host.isPromoter ? ' <span class="tag">Promoter</span>' : ''}</p>` : ''}
            <div class="cta-row">
              ${rsvpBtn(e, 'lg')}
              <button class="btn ${e.saved ? 'on' : ''}" data-save-event="${e.id}" aria-pressed="${!!e.saved}">${icon('bookmark')}<span>${e.saved ? 'Saved' : 'Save'}</span></button>
              ${e.link ? `<a class="btn" href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">Tickets</a>` : ''}
              <a class="btn" href="${icsHref(e)}" download="${esc(e.title)}.ics">${icon('calendar')}Add to calendar</a>
              <button class="btn" data-share="/event/${e.id}">${icon('share')}Share</button>
              ${r.own ? `<a class="btn" href="/studio/event/${e.id}">${icon('edit')}Edit</a>` : `<button class="icon-btn" data-report="event:${e.id}" aria-label="Report this event" title="Report">${icon('flag')}</button>`}
            </div>
          </div>
        </div>
      </section>
      <div class="mix-cols">
        <div>
          <section class="section"><h2 class="sec-title">Who’s going</h2>
            <div class="who-going">
              <span class="stack-av">${(e.friendsGoing.length ? e.friendsGoing : r.goingSample).slice(0, 6).map(u => avatar(u, 'md')).join('')}</span>
              <div><strong data-going="${e.id}">${fmtCount(e.going)} going</strong>${session.me?.privateGoing ? '<div class="private-tag">Your going is private</div>' : ''}<div class="dim small">${e.friendsGoing.length ? `including ${e.friendsGoing.map(u => esc(u.name)).join(', ')}` : 'Be the first of your friends'}</div></div>
            </div>
          </section>
          ${r.recordings.length ? `<section class="section"><h2 class="sec-title">${icon('disc')}Official recordings</h2><p class="dim sec-sub">Posted by the people who played this night.</p>${mixRows(r.recordings)}</section>`
            : r.past && session.me?.dj && (r.own || r.lineup.some(u => u.id === session.me?.id)) ? `<section class="nudge">${icon('upload')}<div><strong>Post the recording</strong><p class="dim small">Upload your set from this night and it shows up here as the official recording.</p></div><a class="btn sm" href="/studio/upload?event=${esc(e.id)}">Upload</a></section>` : ''}
          ${e.description ? `<section class="section"><h2 class="sec-title">About</h2><p class="prewrap lead">${esc(e.description)}</p></section>` : ''}
          <section class="section"><h2 class="sec-title">Lineup</h2>${r.lineup.length ? `<div class="dgrid">${r.lineup.map(djCard).join('')}</div>` : '<p class="dim">Lineup to be announced.</p>'}</section>
        </div>
        <aside class="mix-side">
          <section class="side-card"><h3 class="side-title">${icon('pin')}${esc(e.venue)}</h3><div class="mini-map" id="ev-mini"></div><p class="dim small">${esc(cityName(e.city))}</p></section>
          ${r.more.length ? `<section class="side-card"><h3 class="side-title">Also nearby</h3><div class="erows">${r.more.map(eventRow).join('')}</div></section>` : ''}
        </aside>
      </div>`,
    async after(root) {
      try {
        const L = await loadLeaflet();
        const el = $('#ev-mini', root);
        if (!el || !document.body.contains(el)) return;
        const map = baseMap(L, el, [e.lat, e.lng], 14);
        (root._cleanup ||= []).push(() => map.remove());
        L.circleMarker([e.lat, e.lng], { radius: 9, color: '#0b0b0f', weight: 3, fillColor: '#c8f73d', fillOpacity: 1 }).addTo(map);
      } catch { $('#ev-mini', root)?.remove(); }
    },
  };
}

/* ---------- friends ---------- */

export async function viewFriends() {
  if (!session.me) {
    return { title: 'Friends · Cueup', html: `<header class="page-head"><h1>Friends</h1></header>${emptyState('See what your friends are into', 'Follow friends to see what they’re listening to, what they’re hearting, and where they’re going out.', '<a class="btn primary" href="/join">Join free</a>')}` };
  }
  const r = await api('/api/friends');
  remember(r.listening.map(x => x.mix));
  remember(r.hearting);
  const live = r.listening.filter(x => x.live), recent = r.listening.filter(x => !x.live);
  return {
    title: 'Friends · Cueup',
    html: `<header class="page-head row"><div><h1>Friends</h1><p class="dim">${r.count ? `${r.count} friend${r.count === 1 ? '' : 's'}` : 'Follow people to see them here'}</p></div>
        <a class="btn" href="/search">${icon('search')}Find friends</a></header>
      ${!r.count ? emptyState('No friends yet', 'Follow people you know to see what they’re playing and where they’re going.') : ''}
      ${r.listening.length ? `<section class="section"><h2 class="sec-title">${live.length ? `<span class="live-dot"></span>Listening now` : 'Recently played'}</h2>
        <div class="frows grid2">${(live.length ? live : recent).map(friendRow).join('')}</div>
        ${live.length && recent.length ? `<details class="more"><summary>Recently played</summary><div class="frows grid2">${recent.map(friendRow).join('')}</div></details>` : ''}</section>` : ''}
      ${r.goingOut.length ? `<section class="section"><h2 class="sec-title">Going out</h2><div class="egrid">${r.goingOut.map(eventCard).join('')}</div></section>` : ''}
      ${mixRail('Your friends are hearting', r.hearting)}
      ${r.suggestions.length ? `<section class="section"><h2 class="sec-title">People you might know</h2><div class="pgrid">${r.suggestions.map(personCard).join('')}</div></section>` : ''}`,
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
    body = !r.following.length ? emptyState('Not following anyone yet', 'Follow DJs to get their new mixes on your home page, and friends to see what they’re playing.', '<a class="btn primary" href="/explore">Find DJs to follow</a>')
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
    <div class="demo-row"><button class="btn wide" data-demo="listener">${icon('headphones')}Demo listener</button><button class="btn wide" data-demo="dj">${icon('disc')}Demo DJ</button><button class="btn wide" data-demo="promoter">${icon('ticket')}Demo promoter</button>${session.demoAdmin ? `<button class="btn wide" data-demo="admin">${icon('shield')}Demo admin</button>` : ''}</div>` : '';
}

const ROLES = {
  listener: ['headphones', 'Listener', 'Stream mixes, follow DJs, find parties'],
  dj: ['disc', 'DJ', 'Upload mixes, go live, post your sets'],
  promoter: ['ticket', 'Promoter', 'Post events and book DJs'],
};
export async function viewJoin({ query }) {
  const role = ROLES[query.get('role')] ? query.get('role') : query.get('dj') === '1' ? 'dj' : 'listener';
  const dj = role === 'dj';
  return {
    title: 'Join Cueup',
    html: `<div class="auth">
      <div class="auth-card">
        <div class="logo"><span class="logo-mark"></span>cueup<sup class="tm" aria-label="trademark">™</sup></div>
        <h1>${dj ? 'Join as a DJ' : role === 'promoter' ? 'Join as a promoter' : 'Create your free account'}</h1>
        <p class="dim">${dj ? 'Upload your mixes, post your events and grow a following.' : role === 'promoter' ? 'Post your events, book Cueup DJs and see who’s coming.' : 'Save mixes, follow DJs and find parties near you.'}</p>
        <form id="join" class="form" novalidate>
          <div class="role-pick" role="radiogroup" aria-label="I’m joining as">
            ${Object.entries(ROLES).map(([k, [ic, label, hint]]) => `<label class="role-opt"><input type="radio" name="role" value="${k}" ${k === role ? 'checked' : ''}><span>${icon(ic)}<b>${label}</b><small>${hint}</small></span></label>`).join('')}
          </div>
          <label class="field"><span>Name</span><input name="name" autocomplete="name" maxlength="40" required></label>
          <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
          <label class="field"><span>Password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label>
          ${session.inviteOnly ? `<label class="field"><span>Invite code</span><input name="invite" autocomplete="off" autocapitalize="characters" required value="${esc(query.get('invite') || '')}"><small class="dim">Cueup is invite-only while we test it.</small></label>` : ''}
          <div class="field"><span>City</span><div class="with-btn">${cityPicker('london', { id: 'join-city' })}<button type="button" class="btn sm" data-locate="#join-city">${icon('pin')}Locate</button></div><small class="dim">So we can show you events nearby.</small></div>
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
          const { user } = await api('/api/signup', { method: 'POST', body: { name: f.get('name'), email: f.get('email'), password: f.get('password'), city: f.get('city'), role: f.get('role'), invite: f.get('invite') || '' } });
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
      <div class="logo"><span class="logo-mark"></span>cueup<sup class="tm" aria-label="trademark">™</sup></div>
      <h1>Welcome back</h1>
      <form id="login" class="form">
        <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="field"><span class="field-top">Password<a class="link small" href="/forgot">Forgot password?</a></span><input name="password" type="password" autocomplete="current-password" required></label>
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

const authCard = (title, body) => `<div class="auth"><div class="auth-card">
  <div class="logo"><span class="logo-mark"></span>cueup<sup class="tm" aria-label="trademark">™</sup></div>
  <h1>${title}</h1>${body}</div></div>`;

export async function viewForgot() {
  return {
    title: 'Reset password · Cueup',
    html: authCard('Forgot your password?', `<p class="dim">Enter your email and we’ll send you a link to choose a new one.</p>
      <form id="forgot" class="form">
        <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
        <p class="form-error" hidden></p>
        <button class="btn primary wide lg" type="submit">Send reset link</button>
      </form>
      <p class="dim small center"><a class="link" href="/login">Back to log in</a></p>`),
    after(root) {
      const form = $('#forgot', root);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        try {
          await api('/api/password/forgot', { method: 'POST', body: { email: form.email.value } });
          form.outerHTML = `<div class="notice">${icon('mail')}<div><strong>Check your inbox</strong><p class="dim small">If ${esc(form.email.value)} has a Cueup account, a reset link is on its way. It works for an hour. Check spam if it doesn’t arrive.</p></div></div>`;
        } catch (err) { formError(form, err.message); }
      });
    },
  };
}

export async function viewReset({ query }) {
  const token = query.get('token') || '';
  if (!token) return { redirect: '/forgot' };
  return {
    title: 'Choose a new password · Cueup',
    html: authCard('Choose a new password', `<form id="reset" class="form">
        <label class="field"><span>New password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label>
        <p class="form-error" hidden></p>
        <button class="btn primary wide lg" type="submit">Save password</button>
      </form>`),
    after(root) {
      history.replaceState(null, '', '/reset'); // keep the token out of history and screenshots
      const form = $('#reset', root);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        try {
          const { user } = await api('/api/password/reset', { method: 'POST', body: { token, password: form.password.value } });
          setMe(user);
          toast('Password changed. You’re logged in.');
          window.cueup.go(user.onboarded ? '/' : '/welcome');
        } catch (err) { formError(form, err.message); }
      });
    },
  };
}

export async function viewVerify({ query }) {
  const token = query.get('token') || '';
  try {
    const { user } = await api('/api/verify', { method: 'POST', body: { token } });
    setMe(user);
    window.cueup.renderChrome();
    return {
      title: 'Email confirmed · Cueup',
      html: authCard('You’re confirmed', `<p class="dim">Thanks${user.name ? `, ${esc(firstName(user.name))}` : ''}. You can now comment${user.dj ? ', upload mixes, post events and go live' : ' and post events'}.</p>
        <a class="btn primary wide lg" href="${user.onboarded ? '/' : '/welcome'}">Continue</a>`),
      after() { history.replaceState(null, '', '/verify'); },
    };
  } catch (err) {
    return {
      title: 'Confirm your email · Cueup',
      html: authCard('That link didn’t work', `<p class="dim">${esc(err.message)}</p>
        ${session.me && !session.me.emailVerified ? `<button class="btn primary wide lg" data-resend-verify>Send a new link</button>` : '<a class="btn primary wide lg" href="/login">Log in</a>'}`),
    };
  }
}

const ADMIN_TABS = [['overview', 'chart', 'Overview'], ['users', 'users', 'Users'], ['mixes', 'disc', 'Mixes'], ['events', 'calendar', 'Events'], ['reports', 'flag', 'Reports']];
const roleLabel = { listener: 'Listener', dj: 'DJ', promoter: 'Promoter', staff: 'Staff' };
const shortDate = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export async function viewAdmin({ query }) {
  if (!session.me?.isAdmin) return viewNotFound();
  const tab = ADMIN_TABS.some(([k]) => k === query.get('tab')) ? query.get('tab') : 'overview';
  const q = query.get('q') || '';
  const filter = query.get('f') || '';
  const link = (changes = {}) => { const u = new URLSearchParams({ tab, q, f: filter, ...changes }); for (const [k, v] of [...u]) if (!v || (k === 'tab' && v === 'overview')) u.delete(k); return `/admin${u.toString() ? '?' + u : ''}`; };
  const body = await ADMIN[tab]({ q, filter, link });
  const searchBox = ['users', 'mixes', 'events'].includes(tab) ? `<form class="admin-search" id="admin-search"><input name="q" value="${esc(q)}" placeholder="Search ${tab}" aria-label="Search ${tab}"><button class="btn sm">Search</button></form>` : '';
  return {
    title: 'Admin · Cueup',
    html: `<header class="page-head"><div class="eyebrow">Admin</div><h1>Cueup admin</h1></header>
      <nav class="admin-tabs" aria-label="Admin sections">${ADMIN_TABS.map(([k, ic, l]) => `<a href="${link({ tab: k, q: '', f: '' })}" class="${k === tab ? 'on' : ''}" ${k === tab ? 'aria-current="page"' : ''}>${icon(ic)}${l}${k === 'reports' && body.open ? ` <span class="count">${body.open}</span>` : ''}</a>`).join('')}</nav>
      ${searchBox}${body.html}`,
    after(root) {
      bindCharts(root);
      $('#admin-search', root)?.addEventListener('submit', e => { e.preventDefault(); window.cueup.go(link({ q: e.target.q.value.trim() })); });
      root.addEventListener('click', async e => {
        const b = e.target.closest('[data-admin],[data-admin-user],[data-admin-mix],[data-admin-event]');
        if (!b) return;
        const d = b.dataset;
        const [path, method, payload, sure] = d.admin ? (() => { const [id, action] = d.admin.split(':'); return [`/api/admin/reports/${id}`, 'POST', { action }, { remove: 'Remove this for everyone?', 'remove-copyright': 'Remove this mix and give the DJ a copyright strike?', suspend: 'Suspend this account? They’ll be logged out and their profile hidden.' }[action]]; })()
          : d.adminUser ? (() => { const [id, action] = d.adminUser.split(':'); return [`/api/admin/users/${id}`, 'POST', { action }, action === 'suspend' ? 'Suspend this account? They’ll be logged out and their profile and mixes hidden.' : null]; })()
          : d.adminMix ? (() => { const [id, action] = d.adminMix.split(':'); return [`/api/admin/mixes/${id}`, 'POST', { action }, action === 'remove' ? 'Remove this mix for everyone?' : null]; })()
          : [`/api/admin/events/${d.adminEvent}`, 'DELETE', undefined, 'Delete this event for everyone? People who said they’re going will lose it from their plans.'];
        if (sure && !confirm(sure)) return;
        b.disabled = true;
        try { await api(path, { method, body: payload }); toast('Done'); window.cueup.go(location.pathname + location.search, { replace: true }); }
        catch (err) { b.disabled = false; toast(err.message); }
      });
    },
  };
}

const pager = (total, shown) => (total > shown ? `<p class="dim small">Showing ${shown} of ${fmtCount(total)}. Search to narrow it down.</p>` : `<p class="dim small">${fmtCount(total)} total</p>`);
const filterChips = (opts, filter, link) => `<div class="chips small-chips admin-filters">${opts.map(([k, l]) => `<a class="chip ${filter === k ? 'on' : ''}" href="${link({ f: k })}">${l}</a>`).join('')}</div>`;

const ADMIN = {
  async overview() {
    const [d, rep] = await Promise.all([api('/api/admin/overview'), api('/api/admin/reports')]);
    const t = d.totals;
    const tile = (label, value, sub = '', href = '') => `<${href ? `a href="${href}"` : 'div'} class="stat">${`<span class="stat-label">${label}</span><strong class="stat-value">${fmtCount(value)}</strong>${sub ? `<span class="stat-sub dim">${sub}</span>` : ''}`}</${href ? 'a' : 'div'}>`;
    return {
      open: rep.reports.filter(r => r.status === 'open').length,
      html: `<div class="stats">
          ${tile('People', t.users, `${fmtCount(t.newUsers7)} joined this week`, '/admin?tab=users')}
          ${tile('DJs', t.djs, `${fmtCount(t.promoters)} promoters · ${fmtCount(t.listeners)} listeners`, '/admin?tab=users&f=dj')}
          ${tile('Live mixes', t.mixes, `${fmtCount(t.drafts)} drafts · ${fmtCount(t.removed)} removed`, '/admin?tab=mixes')}
          ${tile('Plays', t.plays30, 'last 30 days')}
          ${tile('Upcoming events', t.upcomingEvents, `${fmtCount(t.rsvps)} RSVPs in total`, '/admin?tab=events')}
          ${tile('Open reports', t.openReports, t.suspended ? `${t.suspended} suspended accounts` : 'Nothing suspended', '/admin?tab=reports')}
        </div>
        ${t.unverified ? `<p class="dim small">${fmtCount(t.unverified)} people haven’t confirmed their email yet.</p>` : ''}
        <div class="chart-grid">
          ${dailyChart(d.signups, { title: 'New sign-ups per day', unit: 'sign-ups' })}
          ${dailyChart(d.plays, { title: 'Plays per day', unit: 'plays' })}
          ${dailyChart(d.rsvps, { title: 'Event RSVPs per day', unit: 'RSVPs' })}
        </div>
        <div class="chart-grid three">
          ${rankList(d.topMixes.map(m => ({ label: `${m.title} · ${m.dj?.name || ''}`, href: `/mix/${m.id}`, value: m.recentPlays })), { title: 'Top mixes, last 30 days', unit: 'plays' })}
          ${rankList(d.topGenres.map(g => ({ label: g.name, href: `/genre/${g.id}`, value: g.plays })), { title: 'Top genres by plays', unit: 'plays' })}
          ${rankList(d.topCities.map(c => ({ label: c.name, value: c.users })), { title: 'Where people are', unit: 'people' })}
        </div>`,
    };
  },

  async users({ q, filter, link }) {
    const d = await api(`/api/admin/users?q=${encodeURIComponent(q)}&role=${encodeURIComponent(filter)}`);
    return {
      html: `${filterChips([['', 'Everyone'], ['listener', 'Listeners'], ['dj', 'DJs'], ['promoter', 'Promoters'], ['suspended', 'Suspended']], filter, link)}
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Name</th><th>Role</th><th>City</th><th>Joined</th><th class="num">Mixes</th><th class="num">Events</th><th>Status</th><th></th></tr></thead>
          <tbody>${d.users.map(u => `<tr>
            <td><a class="admin-who" href="/u/${esc(u.handle)}">${avatar(u, 'xs')}<span><b>${esc(u.name)}</b><small class="dim">${esc(u.email)}</small></span></a></td>
            <td>${roleLabel[u.role]}${u.admin ? ' <span class="tag">Admin</span>' : ''}</td>
            <td>${esc(cityName(u.city))}</td><td class="nowrap">${shortDate(u.createdAt)}</td>
            <td class="num">${u.mixes}</td><td class="num">${u.events}</td>
            <td>${u.suspended ? '<span class="tag warn">Suspended</span>' : u.verified ? '<span class="dim small">Active</span>' : '<span class="tag">Unconfirmed</span>'}${u.strikes ? ` <span class="tag">${u.strikes} strike${u.strikes > 1 ? 's' : ''}</span>` : ''}${u.demo ? ' <span class="dim small">demo</span>' : ''}</td>
            <td class="actions">${u.admin ? '' : `
              ${!u.verified ? `<button class="btn xs" data-admin-user="${u.id}:verify">Confirm email</button>` : ''}
              ${u.role === 'listener' || u.role === 'dj' ? `<button class="btn xs" data-admin-user="${u.id}:make-promoter">Make promoter</button>` : ''}
              ${u.role === 'promoter' ? `<button class="btn xs" data-admin-user="${u.id}:remove-promoter">Remove promoter</button>` : ''}
              ${u.suspended ? `<button class="btn xs" data-admin-user="${u.id}:restore">Restore</button>` : `<button class="btn xs danger" data-admin-user="${u.id}:suspend">Suspend</button>`}`}</td>
          </tr>`).join('') || `<tr><td colspan="8" class="dim">Nobody matches.</td></tr>`}</tbody>
        </table></div>${pager(d.total, d.users.length, link)}`,
    };
  },

  async mixes({ q, filter, link }) {
    const d = await api(`/api/admin/mixes?q=${encodeURIComponent(q)}&status=${encodeURIComponent(filter)}`);
    return {
      html: `${filterChips([['', 'All'], ['live', 'Live'], ['draft', 'Drafts'], ['removed', 'Removed']], filter, link)}
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Mix</th><th>DJ</th><th>Genre</th><th>Posted</th><th class="num">Plays</th><th>Status</th><th></th></tr></thead>
          <tbody>${d.mixes.map(m => `<tr>
            <td><a class="admin-who" href="/mix/${m.id}">${cover(m, 'sm xs')}<span><b>${esc(m.title)}</b>${m.recordedAt ? `<small class="dim">Official recording · ${esc(m.recordedAt.title)}</small>` : ''}</span></a></td>
            <td>${m.dj ? `<a class="link" href="/u/${esc(m.dj.handle)}">${esc(m.dj.name)}</a>` : ''}</td>
            <td>${esc(genreName(m.genre))}</td><td class="nowrap">${shortDate(m.createdAt)}</td><td class="num">${fmtCount(m.plays)}</td>
            <td>${m.status === 'removed' ? '<span class="tag warn">Removed</span>' : m.status === 'draft' ? '<span class="tag">Draft</span>' : '<span class="dim small">Live</span>'}</td>
            <td class="actions">${m.status === 'removed' ? `<button class="btn xs" data-admin-mix="${m.id}:restore">Restore</button>` : m.status === 'live' ? `<button class="btn xs danger" data-admin-mix="${m.id}:remove">Remove</button>` : ''}</td>
          </tr>`).join('') || `<tr><td colspan="7" class="dim">No mixes match.</td></tr>`}</tbody>
        </table></div>${pager(d.total, d.mixes.length, link)}`,
    };
  },

  async events({ q, filter, link }) {
    const when = filter === 'past' ? 'past' : 'upcoming';
    const d = await api(`/api/admin/events?q=${encodeURIComponent(q)}&when=${when}`);
    return {
      html: `${filterChips([['', 'Upcoming'], ['past', 'Past']], filter, link)}
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Event</th><th>Host</th><th>Date</th><th>Where</th><th class="num">Going</th><th class="num">Views</th><th>Tickets</th><th></th></tr></thead>
          <tbody>${d.events.map(e => `<tr>
            <td><a class="link strong" href="/event/${e.id}">${esc(e.title)}</a><small class="dim block">${e.lineup.map(u => esc(u.name)).join(', ') || 'No lineup'}</small></td>
            <td>${e.host ? `<a class="link" href="/u/${esc(e.host.handle)}">${esc(e.host.name)}</a>${e.host.isPromoter ? ' <span class="dim small">promoter</span>' : ''}` : ''}</td>
            <td class="nowrap">${esc(new Date(e.date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }))}</td>
            <td>${esc(e.venue)}, ${esc(cityName(e.city))}</td><td class="num">${fmtCount(e.going)}</td><td class="num">${fmtCount(e.views)}</td>
            <td>${e.link ? `<a class="link small" href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">Link</a>` : '<span class="dim small">None</span>'}</td>
            <td class="actions"><a class="btn xs" href="/studio/event/${e.id}">Edit</a><button class="btn xs danger" data-admin-event="${e.id}">Delete</button></td>
          </tr>`).join('') || `<tr><td colspan="8" class="dim">No events match.</td></tr>`}</tbody>
        </table></div>${pager(d.total, d.events.length, link)}`,
    };
  },

  async reports() {
    const { reports } = await api('/api/admin/reports');
    const open = reports.filter(r => r.status === 'open');
    const done = reports.filter(r => r.status !== 'open');
    const who = u => (u ? `<a class="link" href="/u/${esc(u.handle)}">${esc(u.name)}</a> <span class="dim">${esc(u.email)}</span>${u.strikes ? ` <span class="tag">${u.strikes} strike${u.strikes > 1 ? 's' : ''}</span>` : ''}${u.disabled ? ' <span class="tag warn">Suspended</span>' : ''}` : '<span class="dim">Gone</span>');
    const row = r => {
      const t = r.target;
      const what = !t ? '<span class="dim">Already removed</span>'
        : r.kind === 'comment' ? `<blockquote>${esc(t.text)}</blockquote>`
        : `<a class="strong link" href="${esc(t.url)}">${esc(t.title)}</a>${t.status === 'removed' ? ' <span class="tag warn">Removed</span>' : ''}`;
      const actions = r.status !== 'open' ? `<span class="dim small">${r.status === 'dismissed' ? 'Dismissed' : `Done: ${esc(r.action)}`} · ${timeAgo(r.resolvedAt)}</span>`
        : `<div class="cta-row">
            ${t ? (r.kind === 'mix' && r.reason === 'copyright' ? `<button class="btn sm danger" data-admin="${r.id}:remove-copyright">Remove + strike</button>` : '')
              + `<button class="btn sm danger" data-admin="${r.id}:remove">${r.kind === 'user' ? 'Suspend' : 'Remove'}</button>` : ''}
            ${t && r.kind !== 'user' && t.owner && !t.owner.disabled ? `<button class="btn sm" data-admin="${r.id}:suspend">Suspend owner</button>` : ''}
            <button class="btn sm" data-admin="${r.id}:dismiss">Dismiss</button></div>`;
      return `<article class="report-row${r.status === 'open' ? '' : ' done'}">
        <div class="report-head"><span class="badge">${esc(r.kind)}</span><strong>${esc(r.reasonLabel)}</strong><span class="dim small">${timeAgo(r.at)}</span></div>
        <div>${what}</div>
        ${t?.owner ? `<div class="small">${r.kind === 'user' ? 'Account' : 'Posted by'} ${who(t.owner)}</div>` : ''}
        ${r.claimant ? `<div class="small claimant"><b>Copyright notice</b> from ${esc(r.claimant.name)}${r.claimant.organisation ? ` (${esc(r.claimant.organisation)})` : ''}, <a class="link" href="mailto:${esc(r.claimant.email)}">${esc(r.claimant.email)}</a>. Signed “${esc(r.claimant.signature)}”.</div>`
          : `<div class="small dim">Reported by ${who(r.reporter)}</div>`}
        ${r.details ? `<p class="prewrap small">${esc(r.details)}</p>` : ''}
        ${actions}
      </article>`;
    };
    return {
      open: open.length,
      html: `<p class="dim admin-intro">${open.length ? `${open.length} waiting for review.` : 'Nothing waiting. Nice.'} Removing a mix after a copyright notice gives the DJ a strike; three strikes suspends the account.</p>
        <div class="report-list">${open.map(row).join('') || emptyState('All clear', 'New reports show up here, and admins get an email.')}</div>
        ${done.length ? `<h2 class="sec-title">Recently handled</h2><div class="report-list">${done.map(row).join('')}</div>` : ''}`,
    };
  },
};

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
        window.cueup.go(user.dj ? '/studio/profile' : user.promoter ? '/promoter' : '/');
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
          <div class="field"><span>City</span><div class="with-btn">${cityPicker(me.city, { id: 'set-city' })}<button type="button" class="btn sm" data-locate="#set-city">${icon('pin')}Locate</button></div></div>
          <div class="field"><span>Genres you like</span>${genreChips(me.genres, 8)}</div>
          <p class="form-error" hidden></p>
          <button class="btn primary" type="submit">Save changes</button>
        </section>
      </form>
      <section class="form-card narrow">
        <h2>Privacy</h2>
        <label class="toggle"><input type="checkbox" id="private-going" ${me.privateGoing ? 'checked' : ''}><span class="toggle-ui"></span><span><b>Keep the events I’m going to private</b><br><span class="dim small">Friends won’t see you under “going” or on your profile. You’ll still see your own plans, and you’ll still count towards the total.</span></span></label>
      </section>
      <section class="form-card narrow">
        <h2>Appearance</h2>
        <div class="seg theme-seg" role="radiogroup" aria-label="Theme">
          ${[['auto', 'settings', 'Auto'], ['dark', 'moon', 'Dark'], ['light', 'sun', 'Light']].map(([k, ic, l]) => `<button type="button" role="radio" aria-checked="${Theme.getPref() === k}" class="${Theme.getPref() === k ? 'on' : ''}" data-theme-pref="${k}">${icon(ic)}${l}</button>`).join('')}
        </div>
        <p class="dim small">Auto follows your device’s setting.</p>
      </section>
      <section class="form-card narrow">
        <h2>DJ profile</h2>
        ${me.dj ? `<p class="dim">Manage your mixes, bookings and upcoming sets in the Studio.</p><div class="cta-row"><a class="btn primary" href="/studio">Open Studio</a><a class="btn" href="/studio/profile">Edit DJ profile</a></div>`
          : `<p class="dim">DJ? Turn on a DJ profile to upload mixes and get booked. You keep everything you’ve hearted and followed.</p><button class="btn primary" data-become-dj>${icon('disc')}Become a DJ</button>`}
      </section>
      <section class="form-card narrow">
        <h2>Promoter profile</h2>
        ${me.promoter ? `<form id="promoter-form" class="form">
            <label class="field"><span>About your nights</span><textarea name="bio" rows="3" maxlength="600" placeholder="What kind of parties you run, and where">${esc(me.promoter.bio || '')}</textarea></label>
            <div class="two"><label class="field"><span>Instagram</span><input name="instagram" value="${esc(me.promoter.links?.instagram || '')}" placeholder="https://instagram.com/…"></label>
            <label class="field"><span>Website</span><input name="website" value="${esc(me.promoter.links?.website || '')}" placeholder="https://…"></label></div>
            <p class="form-error" hidden></p>
            <div class="cta-row"><button class="btn primary" type="submit">Save</button><a class="btn" href="/promoter">Open dashboard</a></div>
          </form>`
          : `<p class="dim">Run parties? Turn on a promoter profile to post events, book DJs and see who’s coming.</p><button class="btn" data-become-promoter>${icon('ticket')}Become a promoter</button>`}
      </section>
      <section class="form-card narrow">
        <h2>Account</h2>
        <p class="dim">Signed in as ${esc(me.email)}${me.demo ? ' (demo account)' : me.emailVerified ? '' : ' · <b>not confirmed yet</b>'}</p>
        <div class="cta-row">${!me.demo && !me.emailVerified ? `<button class="btn" data-resend-verify>${icon('mail')}Resend confirmation email</button>` : ''}<button class="btn" data-logout>${icon('logout')}Log out</button></div>
      </section>
      ${me.demo ? '' : `<form class="form-card narrow form" id="pw-form">
        <h2>Change password</h2>
        <label class="field"><span>Current password</span><input name="current" type="password" autocomplete="current-password" required></label>
        <label class="field"><span>New password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label>
        <p class="form-error" hidden></p>
        <button class="btn" type="submit">Change password</button>
        <p class="dim small">This logs you out everywhere else.</p>
      </form>
      <form class="form-card narrow form danger-zone" id="delete-form">
        <h2>Delete account</h2>
        <p class="dim">This permanently deletes your profile${me.dj ? ', your mixes and their audio, your events' : ''}, your comments and everything you’ve hearted. It can’t be undone.</p>
        <label class="field"><span>Type your password to confirm</span><input name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-error" hidden></p>
        <button class="btn danger" type="submit">${icon('trash')}Delete my account</button>
      </form>`}`,
    after(root) {
      bindChips(root);
      bindLocate(root);
      $('#private-going', root).addEventListener('change', async e => {
        try {
          const { user } = await api('/api/me', { method: 'PATCH', body: { privateGoing: e.target.checked } });
          setMe(user);
          toast(user.privateGoing ? 'Your plans are now private' : 'Friends can see your plans again');
        } catch (err) { e.target.checked = !e.target.checked; toast(err.message); }
      });
      root.addEventListener('click', e => {
        const b = e.target.closest('[data-theme-pref]');
        if (!b) return;
        Theme.setPref(b.dataset.themePref);
        for (const x of $$('[data-theme-pref]', root)) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }
      });
      $('#promoter-form', root)?.addEventListener('submit', async e => {
        e.preventDefault();
        const f = e.target;
        formError(f, '');
        try {
          const { user } = await api('/api/me', { method: 'PATCH', body: { promoter: { bio: f.bio.value, links: { instagram: f.instagram.value, website: f.website.value } } } });
          setMe(user);
          toast('Saved');
        } catch (err) { formError(f, err.message); }
      });
      $('#pw-form', root)?.addEventListener('submit', async e => {
        e.preventDefault();
        const f = e.target;
        formError(f, '');
        try {
          await api('/api/password/change', { method: 'POST', body: { current: f.current.value, password: f.password.value } });
          f.reset();
          toast('Password changed');
        } catch (err) { formError(f, err.message); }
      });
      $('#delete-form', root)?.addEventListener('submit', async e => {
        e.preventDefault();
        const f = e.target;
        formError(f, '');
        if (!confirm('Delete your Cueup account and everything in it? This can’t be undone.')) return;
        try {
          await api('/api/me/delete', { method: 'POST', body: { password: f.password.value } });
          setMe(null);
          location.href = '/';
        } catch (err) { formError(f, err.message); }
      });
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

/* ---------- promoter dashboard ---------- */

function becomePromoterView() {
  return {
    title: 'Promoter dashboard · Cueup',
    html: `<div class="onboard">${emptyState('Run nights?', 'Turn on a promoter profile to post events, book DJs from Cueup and see who’s coming.', '<button class="btn primary lg" data-become-promoter>Become a promoter</button>')}</div>`,
  };
}

export async function viewPromoter() {
  const me = session.me;
  if (!me.promoter) return becomePromoterView();
  const d = await api('/api/promoter');
  const t = d.totals;
  const tile = (label, value, sub = '') => `<div class="stat"><span class="stat-label">${label}</span><strong class="stat-value">${fmtCount(value)}</strong>${sub ? `<span class="stat-sub dim">${sub}</span>` : ''}</div>`;
  const row = e => `<div class="prow">
      <a class="prow-date" href="/event/${e.id}"><span>${esc(new Date(e.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short' }))}</span><strong>${new Date(e.date + 'T12:00:00').getDate()}</strong></a>
      <div class="prow-main"><a class="strong ellipsis" href="/event/${e.id}">${esc(e.title)}</a>
        <div class="dim small ellipsis">${esc(e.venue)}, ${esc(cityName(e.city))} · ${e.lineup.length ? e.lineup.map(u => esc(u.name)).join(', ') : '<i>No lineup yet</i>'}</div></div>
      <div class="prow-stats">
        <span title="Going"><b>${fmtCount(e.going)}</b> going${e.newGoing ? ` <small class="up">+${e.newGoing} this week</small>` : ''}</span>
        <span title="Saved"><b>${fmtCount(e.saves)}</b> saved</span>
        <span title="Page views"><b>${fmtCount(e.views)}</b> views</span>
        ${e.past ? `<span><b>${e.recordings}</b> recording${e.recordings === 1 ? '' : 's'}</span>` : ''}
      </div>
      <div class="prow-actions">${!e.link && !e.past ? `<span class="tag warn">No ticket link</span>` : ''}<button class="icon-btn sm" data-share="/event/${e.id}" aria-label="Share ${esc(e.title)}" title="Share">${icon('share')}</button>${e.past ? '' : `<a class="icon-btn sm" href="/studio/event/${e.id}" aria-label="Edit ${esc(e.title)}" title="Edit">${icon('edit')}</a>`}</div>
    </div>`;
  return {
    title: 'Promoter dashboard · Cueup',
    html: `<header class="page-head row"><div><div class="eyebrow">Promoter</div><h1>${esc(me.name)}</h1><p class="dim">Your nights, who’s coming, and how they’re doing.</p></div>
        <div class="cta-row"><a class="btn" href="/u/${esc(me.handle)}">${icon('user')}Public page</a><a class="btn primary" href="/studio/event/new">${icon('plus')}Post an event</a></div></header>
      <div class="stats">${tile('Upcoming events', t.upcoming)}${tile('Going', t.going, 'across upcoming events')}${tile('Saved', t.saves, 'people who bookmarked')}${tile('Page views', t.views)}${tile('Followers', t.followers)}</div>
      <section class="section">${dailyChart(d.rsvpsByDay, { title: 'New RSVPs per day', unit: 'RSVPs' })}</section>
      <section class="section"><div class="sec-row"><h2 class="sec-title">Upcoming</h2></div>
        ${d.upcoming.length ? `<div class="plist">${d.upcoming.map(row).join('')}</div>` : emptyState('No upcoming events', 'Post your next night. Add the DJs you’ve booked and a ticket link, and it shows on the Events page and map.', '<a class="btn primary" href="/studio/event/new">Post an event</a>')}</section>
      ${d.past.length ? `<section class="section"><h2 class="sec-title">Past</h2><p class="dim sec-sub">DJs on the lineup can post the official recording of a night once it’s happened.</p><div class="plist">${d.past.map(row).join('')}</div></section>` : ''}
      <section class="nudge">${icon('share')}<div><strong>Sell more tickets</strong><p class="dim small">Share your event page. Friends of people who are going see it on their home page, and everyone nearby sees it on the map.</p></div></section>`,
    after: root => bindCharts(root),
  };
}

/* ---------- DJ studio ---------- */

function becomeDjView() {
  return {
    title: 'Studio · Cueup',
    html: `<div class="onboard">${emptyState('Are you a DJ?', 'Turn on a DJ profile to upload mixes and post your events.', '<button class="btn primary lg" data-become-dj>Become a DJ</button>')}</div>`,
  };
}

export async function viewStudio() {
  if (!session.me.dj) return becomeDjView();
  const r = await api('/api/studio');
  remember(r.mixes);
  const s = r.stats;
  const d = session.me.dj;
  const todo = [!d.bio && 'Add a bio', !r.mixes.length && 'Upload your first mix', !r.events.length && 'Post an event'].filter(Boolean);
  const upcoming = r.events.filter(e => !e.past);
  return {
    title: 'Studio · Cueup',
    html: `<header class="page-head row"><div><div class="eyebrow">Studio</div><h1>${esc(session.me.name)}</h1></div>
        <div class="cta-row"><a class="btn" href="/studio/event/new">${icon('calendar')}Post an event</a><a class="btn" href="/studio/upload">${icon('upload')}Upload a mix</a><a class="btn primary" href="/studio/live"><span class="live-dot"></span>Go live</a></div></header>
      <div class="stats">
        <div class="stat"><span>${icon('plays')}Plays</span><b>${fmtCount(s.plays)}</b></div>
        <div class="stat"><span>${icon('heart')}Hearts</span><b>${fmtCount(s.likes)}</b></div>
        <div class="stat"><span>${icon('users')}Followers</span><b>${fmtCount(s.followers)}</b></div>
        <div class="stat"><span>${icon('comment')}Comments</span><b>${fmtCount(s.comments)}</b></div>
      </div>
      ${todo.length ? `<section class="todo"><div><strong>Get set up</strong><p class="dim small">${todo.join(' · ')}</p></div><a class="btn sm" href="${!d.bio ? '/studio/profile' : !r.mixes.length ? '/studio/upload' : '/studio/event/new'}">Continue</a></section>` : ''}
      <div class="studio-cols">
        <div>
          <section class="section"><h2 class="sec-title">Your mixes</h2>
            ${r.mixes.length ? `<div class="list">${r.mixes.map(m => `
              <div class="lrow" data-mix-id="${m.id}">
                <div class="lrow-cover">${cover(m, 'sm')}${m.status === 'live' ? `<button class="lrow-play" data-play="${m.id}" aria-label="Play">${icon('play')}</button>` : ''}</div>
                <div class="lrow-main"><a class="strong ellipsis" href="/mix/${m.id}">${esc(m.title)}</a><div class="dim small">${m.status === 'live' ? `<a href="/genre/${m.genre}">${esc(genreName(m.genre))}</a> · ${timeAgo(m.createdAt)}` : `<a class="tag warn" href="/studio/edit/${m.id}">${m.audioUrl ? 'Draft: ready to publish' : 'Draft: finish uploading'}</a>`}</div></div>
                <div class="lrow-stat dim small">${icon('plays')}${fmtCount(m.plays)}</div>
                <div class="lrow-stat dim small">${icon('heart')}${fmtCount(m.likes)}</div>
                <div class="lrow-stat dim small">${icon('comment')}${fmtCount(m.comments)}</div>
                ${m.status === 'live' ? `<button class="icon-btn sm" data-share-card="${m.id}" aria-label="Share card for ${esc(m.title)}" title="Share card">${icon('camera')}</button>` : ''}
                <a class="icon-btn sm" href="/studio/edit/${m.id}" aria-label="Edit ${esc(m.title)}">${icon('edit')}</a>
              </div>`).join('')}</div>` : emptyState('No mixes yet', 'Upload a full mix with its tracklist and it goes live straight away.', '<a class="btn primary" href="/studio/upload">Upload your first mix</a>')}
          </section>
          <section class="section"><div class="sec-row"><h2 class="sec-title">Your events</h2><a class="see-all" href="/studio/event/new">+ New</a></div>
            ${upcoming.length ? `<div class="erows">${upcoming.map(e => `<div class="erow-edit">${eventRow(e)}<a class="icon-btn sm" href="/studio/event/${e.id}" aria-label="Edit ${esc(e.title)}">${icon('edit')}</a></div>`).join('')}</div>`
              : '<p class="dim">No upcoming events. Post one and fans nearby will see it on the Events page.</p>'}
          </section>
        </div>
        <aside>
          <section class="side-card"><h3 class="side-title">Latest comments</h3>
            ${r.recentComments.length ? r.recentComments.map(c => `<div class="mini-comment">${avatar(c.user, 'xs')}<div><b>${esc(c.user.name)}</b> on <a href="/mix/${c.mixId}#comments">${esc(c.mixTitle)}</a><p>${esc(c.text)}</p><span class="dim small">${timeAgo(c.at)}</span></div></div>`).join('') : '<p class="dim small">No comments yet.</p>'}
          </section>
          <section class="side-card"><h3 class="side-title">Your DJ profile</h3>
            <p class="dim small">Bio, genres and links shown on your profile.</p>
            <div class="cta-row"><a class="btn sm" href="/studio/profile">Edit</a><a class="btn ghost sm" href="/u/${esc(session.me.handle)}">View</a></div>
          </section>
        </aside>
      </div>`,
  };
}

export async function viewEventForm({ id }) {
  const me = session.me;
  if (!me.dj && !me.promoter) return becomeDjView();
  const home = me.promoter ? ['/promoter', 'Promoter dashboard'] : ['/studio', 'Studio'];
  let e = { title: '', date: '', time: '22:00', venue: '', city: me.city, genre: me.dj?.genres[0] || me.genres[0] || '', price: '', link: '', description: '', lineup: [] };
  if (id) {
    const r = await api(`/api/events/${encodeURIComponent(id)}`).catch(() => null);
    if (!r || !r.own) return viewNotFound('You can only edit your own events.');
    e = r.event;
  }
  const minDate = new Date().toISOString().slice(0, 10);
  return {
    title: `${id ? 'Edit event' : 'Post an event'} · Cueup`,
    html: `<header class="page-head"><div class="eyebrow"><a href="${home[0]}">${home[1]}</a></div><h1>${id ? 'Edit event' : 'Post an event'}</h1><p class="dim">It’ll show on the Events page and map for people nearby, on your profile, and on the profiles of the DJs you book.</p></header>
      <form id="evf" class="form narrow">
        <section class="form-card">
          <label class="field"><span>Event name</span><input name="title" value="${esc(e.title)}" maxlength="80" required placeholder="e.g. Amapiano Sundays"></label>
          <div class="field-row">
            <label class="field"><span>Date</span><input type="date" name="date" value="${esc(e.date)}" min="${minDate}" required></label>
            <label class="field"><span>Starts</span><input type="time" name="time" value="${esc(e.time)}" required></label>
          </div>
          <div class="field-row">
            <label class="field"><span>Venue</span><input name="venue" value="${esc(e.venue)}" maxlength="80" required placeholder="Venue name"></label>
            <div class="field"><span>City</span>${cityPicker(e.city)}</div>
          </div>
          <div class="field-row">
            <label class="field"><span>Genre</span><select name="genre" required><option value="">Choose</option>${GENRES.map(g => `<option value="${g.id}" ${e.genre === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
            <label class="field"><span>Price</span><input name="price" value="${esc(e.price)}" maxlength="30" placeholder="Free, £10, ₦5,000…"></label>
          </div>
          <div class="field"><span>Lineup <small class="dim">(DJs on Cueup${me.dj && !me.promoter ? '; you’re on it already' : ''})</small></span>
            <div class="lineup-chips" id="lineup-chips"></div>
            <div class="lineup-search"><input id="lineup-q" placeholder="Search DJs by name" autocomplete="off" aria-label="Add a DJ to the lineup"><div class="lineup-results" id="lineup-results" hidden></div></div>
          </div>
          <label class="field"><span>Ticket link <small class="dim">(optional)</small></span><input name="link" value="${esc(e.link)}" placeholder="https://…"></label>
          <label class="field"><span>Description <small class="dim">(optional)</small></span><textarea name="description" rows="4" maxlength="1000" placeholder="Dress code, doors, what to expect">${esc(e.description || '')}</textarea></label>
        </section>
        <p class="form-error" hidden></p>
        <div class="cta-row"><button class="btn primary lg" type="submit">${id ? 'Save changes' : 'Post event'}</button>${id ? `<button class="btn danger lg" type="button" id="ev-delete">${icon('trash')}Cancel event</button>` : ''}</div>
      </form>`,
    after(root) {
      bindCityCombos(root);
      const form = $('#evf', root);
      // Lineup: chips for booked DJs, plus a search box to add more.
      const lineup = new Map((e.lineup || []).filter(u => u.id !== me.id || me.promoter).map(u => [u.id, u]));
      const chips = $('#lineup-chips', root), q = $('#lineup-q', root), results = $('#lineup-results', root);
      const paint = () => { chips.innerHTML = [...lineup.values()].map(u => `<span class="lchip">${avatar(u, 'xs')}${esc(u.name)}<button type="button" class="icon-btn xs" data-unbook="${u.id}" aria-label="Remove ${esc(u.name)}">${icon('close')}</button></span>`).join('') || '<span class="dim small">No DJs added yet.</span>'; };
      paint();
      chips.addEventListener('click', ev => { const b = ev.target.closest('[data-unbook]'); if (b) { lineup.delete(b.dataset.unbook); paint(); } });
      let seq = 0;
      q.addEventListener('input', async () => {
        const mine = ++seq;
        if (!q.value.trim()) { results.hidden = true; return; }
        const { djs } = await api(`/api/djs?q=${encodeURIComponent(q.value.trim())}`);
        if (mine !== seq) return;
        const list = djs.filter(u => !lineup.has(u.id) && u.id !== me.id);
        results.innerHTML = list.length ? list.map(u => `<button type="button" class="lineup-hit" data-book="${u.id}">${avatar(u, 'xs')}<span>${esc(u.name)}<small class="dim"> · ${esc(cityName(u.city))}</small></span></button>`).join('') : '<p class="dim small pad">No DJs found.</p>';
        results.hidden = false;
        results._djs = list;
      });
      results.addEventListener('click', ev => {
        const b = ev.target.closest('[data-book]');
        if (!b) return;
        lineup.set(b.dataset.book, results._djs.find(u => u.id === b.dataset.book));
        q.value = ''; results.hidden = true; paint(); q.focus();
      });
      form.addEventListener('submit', async ev => {
        ev.preventDefault();
        formError(form, '');
        const body = { ...Object.fromEntries(new FormData(form)), lineup: [...lineup.keys()] };
        try {
          const { event } = await api(id ? `/api/events/${id}` : '/api/events', { method: id ? 'PATCH' : 'POST', body });
          toast(id ? 'Event updated' : 'Event posted');
          window.cueup.go(`/event/${event.id}`);
        } catch (err) { formError(form, err.message); }
      });
      $('#ev-delete', root)?.addEventListener('click', async () => {
        if (!confirm(`Cancel “${e.title}”? It will be removed for everyone who said they’re going.`)) return;
        try { await api(`/api/events/${id}`, { method: 'DELETE' }); toast('Event cancelled'); window.cueup.go(home[0]); } catch (err) { toast(err.message); }
      });
    },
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

// "Recorded at": past events this DJ hosted or played. Shown only when there are some.
function recordedAtField(nights, selected) {
  if (!nights.length) return '';
  const date = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return `<label class="field"><span>Recorded at</span><select name="eventId">
      <option value="">Not a recording of one of your events</option>
      ${nights.map(e => `<option value="${esc(e.id)}" ${selected === e.id ? 'selected' : ''}>${esc(e.title)} · ${esc(e.venue)}, ${esc(cityName(e.city))} · ${date(e.date)}</option>`).join('')}
    </select><small class="dim">Pick a night you hosted or played and this becomes its official recording, shown on the event page and to everyone who went.</small></label>`;
}

/* ---------- upload helpers ---------- */

const TRACKLIST_FORMATS = '.cue,.csv,.nml,.txt,.m3u,.m3u8';

function tracklistField(value = '') {
  return `<div class="field">
      <div class="field-top"><span>Tracklist</span><label class="btn ghost sm">${icon('upload')}Import from DJ software<input type="file" name="tracklistFile" accept="${TRACKLIST_FORMATS}" hidden></label></div>
      <textarea name="tracklist" rows="8" class="mono" placeholder="0:00 Artist - Track title&#10;4:12 Artist - Next track&#10;1:02:30 Artist - Later track">${esc(value)}</textarea>
      <small class="dim" data-tracklist-note>Import a CUE sheet, Serato or Traktor history, a Rekordbox or VirtualDJ export, or paste a list (from 1001Tracklists, say). Listeners can tap a track to jump to it.</small>
    </div>`;
}

const tracklistLines = tracks => tracks.map(t => `${fmtTime(t.start)} ${t.artist ? t.artist + ' - ' : ''}${t.title}`).join('\n');

// Reads an exported tracklist file (or a pasted list) into the textarea.
function bindTracklist(form, getDuration, onChange) {
  const note = form.querySelector('[data-tracklist-note]');
  const fill = (text, name) => {
    const r = importTracklist(text, name, getDuration());
    if (!r.tracks.length) { toast('Couldn’t find any tracks in that'); return false; }
    form.tracklist.value = tracklistLines(r.tracks);
    note.innerHTML = `${r.tracks.length} tracks from your ${esc(r.format)}.${r.estimated ? ' <strong>It had no timings, so tracks are spread evenly. Adjust the times to match your mix.</strong>' : ''}`;
    onChange?.();
    return true;
  };
  form.tracklistFile.addEventListener('change', async () => {
    const f = form.tracklistFile.files[0];
    if (f) fill(await f.text(), f.name);
    form.tracklistFile.value = '';
  });
  // A pasted list in another layout ("[04:29] Artist - Title", numbered lists…) gets tidied into Cueup's format.
  form.tracklist.addEventListener('paste', () => setTimeout(() => {
    const text = form.tracklist.value;
    const tidy = /^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\s+\S/;
    if (text.split(/\r?\n/).filter(Boolean).some(l => !tidy.test(l))) fill(text, '');
    else onChange?.();
  }, 0));
  form.tracklist.addEventListener('input', () => onChange?.());
}

// A starter description from what Cueup already knows. The DJ can rewrite it; once they type, it's theirs.
function starterDescription({ duration, genre, eventLabel, tracklist }) {
  const g = GENRE_INDEX[genre];
  if (!g || !duration) return '';
  const mins = Math.round(duration / 60);
  const length = mins >= 90 ? `${Math.round((mins / 60) * 2) / 2} hours` : `${mins} minutes`;
  const artists = [...new Set(String(tracklist || '').split(/\r?\n/).map(l => /^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\s+(.+?)\s+[-–—]\s+/.exec(l)?.[1]).filter(Boolean))];
  return `${length} of ${g.name.toLowerCase()} from ${session.me.name}${eventLabel ? `, recorded live at ${eventLabel}` : ''}. ${g.blurb}`
    + (artists.length ? ` Featuring ${artists.slice(0, 3).join(', ')}${artists.length > 3 ? ' and more' : ''}.` : '');
}

function miniWave(peaks) {
  const n = peaks.length, bw = 100 / n;
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${peaks.map((v, i) => { const h = Math.max(4, (v / 255) * 100); return `<rect x="${(i * bw + bw * 0.15).toFixed(2)}" y="${((100 - h) / 2).toFixed(2)}" width="${(bw * 0.7).toFixed(2)}" height="${h.toFixed(2)}"/>`; }).join('')}</svg>`;
}

const isAudio = f => /^audio\//.test(f.type) || /\.(mp3|m4a|wav|flac|ogg|aac)$/i.test(f.name);
const titleFrom = name => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);

export async function viewUpload({ query } = {}) {
  if (!session.me.dj) return becomeDjView();
  const [{ events: nights }, defaults] = await Promise.all([api('/api/studio/nights'), api('/api/studio/upload-defaults')]);
  const preset = query?.get('event') || '';
  const genre0 = defaults.lastGenre;
  return {
    title: 'Upload a mix · Cueup',
    html: `<header class="page-head"><div class="eyebrow"><a href="/studio">Studio</a></div><h1>Upload a mix</h1></header>
      <form id="upload" class="upload-form">
        <label class="drop" id="drop">
          <input type="file" name="audio" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac" multiple hidden>
          <span class="drop-icon">${icon('upload')}</span>
          <strong id="drop-title">Drop your mix here</strong>
          <span class="dim small" id="drop-sub">MP3, M4A, WAV, FLAC or OGG, up to 600 MB. It starts uploading straight away. Drop several to save them all as drafts.</span>
          <span class="drop-progress" id="drop-progress" hidden><span class="progress-bar"><i></i></span><span class="dim small" id="drop-label"></span></span>
          <span class="drop-wave" id="drop-wave" hidden></span>
        </label>
        <div id="batch" class="batch" hidden></div>
        <div class="upload-grid" id="details">
          <div class="cover-pick">
            <label class="cover-drop" id="cover-drop"><input type="file" name="cover" accept="image/jpeg,image/png,image/webp" hidden><span id="cover-preview">${defaults.lastCover ? `<img src="${esc(defaults.lastCover.url)}" alt="">` : `${icon('camera')}<span>Add cover art</span><small class="dim">Optional. Square works best.</small>`}</span></label>
            ${defaults.lastCover ? `<label class="check reuse"><input type="checkbox" name="reuseCover" checked><span>Same cover as “${esc(defaults.lastCover.title)}”</span></label>` : ''}
          </div>
          <div class="form">
            <label class="field"><span>Title</span><input name="title" maxlength="90" required placeholder="e.g. Sunday Sessions Vol. 1"></label>
            <label class="field"><span>Genre</span><select name="genre" required><option value="">Choose a genre</option>${GENRES.map(g => `<option value="${g.id}" ${genre0 === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
            ${recordedAtField(nights, preset)}
            ${tracklistField()}
            <label class="field"><span>Description</span><textarea name="description" rows="3" maxlength="1500" placeholder="We’ll write a first draft once your file is in."></textarea><small class="dim" id="desc-note" hidden>Written for you from the genre, length and tracklist. Change anything.</small></label>
            <p class="form-error" hidden></p>
            <p class="dim small">Only the title and genre are required. Everything else can wait.</p>
            <button class="btn primary lg" type="submit" disabled id="publish">Publish mix</button>
          </div>
        </div>
      </form>`,
    after(root) {
      const form = $('#upload', root);
      const drop = $('#drop', root);
      const publish = $('#publish', root);
      let draft = null, duration = 0, coverFile = null, uploaded = false, publishing = false, descTouched = false, file = null;

      const eventLabel = () => (form.eventId?.value ? form.eventId.selectedOptions[0].textContent.split(' · ')[0] : '');
      const refreshDescription = () => {
        if (descTouched || !duration) return;
        const text = starterDescription({ duration, genre: form.genre.value, eventLabel: eventLabel(), tracklist: form.tracklist.value });
        if (text) { form.description.value = text; $('#desc-note', root).hidden = false; }
      };
      form.description.addEventListener('input', () => { descTouched = true; $('#desc-note', root).hidden = true; });
      form.genre.addEventListener('change', refreshDescription);
      form.eventId?.addEventListener('change', refreshDescription);
      bindTracklist(form, () => duration, refreshDescription);

      const progress = (p, text) => {
        $('#drop-progress', root).hidden = false;
        $('.drop-progress .progress-bar i', root).style.width = (p * 100).toFixed(1) + '%';
        $('#drop-label', root).textContent = text;
      };
      const warnLeave = e => { e.preventDefault(); e.returnValue = ''; };

      const finish = () => { window.removeEventListener('beforeunload', warnLeave); toast('Your mix is live 🎉'); window.cueup.go(`/mix/${draft.id}?card=1`); };

      const startUpload = () => {
        uploaded = false;
        window.addEventListener('beforeunload', warnLeave);
        uploadResumable(draft.id, file,
          p => progress(p, `Uploading… ${Math.round(p * 100)}%${publishing ? ' · publishing when done' : ''}`),
          { onWaiting: w => w && ($('#drop-label', root).textContent = 'Connection lost. It will carry on by itself when you’re back online…') })
          .then(r => {
            uploaded = true;
            window.removeEventListener('beforeunload', warnLeave);
            progress(1, 'Uploaded');
            drop.classList.add('ready');
            if (publishing && r.mix?.status === 'live') finish();
          })
          .catch(err => {
            window.removeEventListener('beforeunload', warnLeave);
            $('#drop-label', root).innerHTML = `${esc(err.message)} <button type="button" class="linkish" id="retry">Try again</button>`;
            $('#retry', root)?.addEventListener('click', e => { e.preventDefault(); startUpload(); });
          });
      };

      const measure = async (f, mixId) => {
        const peaks = await computePeaks(f);
        if (!peaks) return;
        await api(`/api/mixes/${mixId}`, { method: 'PATCH', body: { peaks } }).catch(() => {});
        return peaks;
      };

      const single = async f => {
        file = f;
        $('#drop-title', root).textContent = f.name;
        $('#drop-sub', root).textContent = 'Reading length…';
        duration = await probeDuration(f);
        if (!duration) { $('#drop-sub', root).textContent = 'Couldn’t read this file. Try MP3 or M4A.'; return; }
        $('#drop-sub', root).textContent = `${fmtDur(duration)} · ${(f.size / 1048576).toFixed(1)} MB`;
        if (!form.title.value) form.title.value = titleFrom(f.name);
        try {
          ({ mix: draft } = await api('/api/mixes', { method: 'POST', body: { title: form.title.value || titleFrom(f.name), genre: form.genre.value || genre0, duration, eventId: form.eventId?.value || null } }));
        } catch (err) { formError(form, err.message); return; }
        drop.classList.add('locked');
        form.audio.disabled = true;
        publish.disabled = false;
        refreshDescription();
        startUpload();
        measure(f, draft.id).then(peaks => { if (peaks) { const w = $('#drop-wave', root); w.innerHTML = miniWave(peaks); w.hidden = false; } });
      };

      const batch = async files => {
        $('#details', root).hidden = true;
        drop.classList.add('locked');
        form.audio.disabled = true;
        $('#drop-title', root).textContent = `${files.length} mixes`;
        $('#drop-sub', root).textContent = 'Each one is saved as a draft. Add details and publish them whenever you like.';
        const list = $('#batch', root);
        list.hidden = false;
        list.innerHTML = files.map((f, i) => `<div class="batch-row" id="b${i}"><strong class="ellipsis">${esc(f.name)}</strong><span class="progress-bar"><i></i></span><span class="dim small" data-state>Waiting</span><span data-link></span></div>`).join('');
        window.addEventListener('beforeunload', warnLeave);
        for (const [i, f] of files.entries()) {
          const row = $(`#b${i}`, list), state = $('[data-state]', row), bar = $('.progress-bar i', row);
          try {
            const d = await probeDuration(f);
            if (!d) throw new Error('Couldn’t read this file');
            const { mix } = await api('/api/mixes', { method: 'POST', body: { title: titleFrom(f.name), genre: genre0, duration: d } });
            measure(f, mix.id);
            await uploadResumable(mix.id, f, p => { bar.style.width = (p * 100).toFixed(1) + '%'; state.textContent = `${Math.round(p * 100)}%`; });
            state.textContent = 'Saved as a draft';
            $('[data-link]', row).innerHTML = `<a class="btn sm" href="/studio/edit/${mix.id}">Add details</a>`;
          } catch (err) { state.textContent = err.message; row.classList.add('failed'); }
        }
        window.removeEventListener('beforeunload', warnLeave);
        toast('All done. Your drafts are in the Studio.');
      };

      const take = list => {
        const files = [...list].filter(isAudio);
        if (!files.length) return toast('That doesn’t look like an audio file');
        files.length === 1 ? single(files[0]) : batch(files);
      };
      form.audio.addEventListener('change', () => take(form.audio.files));
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); if (!form.audio.disabled) drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
      drop.addEventListener('drop', e => { e.preventDefault(); if (!form.audio.disabled) take(e.dataTransfer.files); });

      form.cover.addEventListener('change', () => {
        coverFile = form.cover.files[0] || null;
        if (coverFile) { $('#cover-preview', root).innerHTML = `<img src="${URL.createObjectURL(coverFile)}" alt="Cover preview">`; if (form.reuseCover) form.reuseCover.checked = false; }
      });
      form.reuseCover?.addEventListener('change', () => {
        if (form.reuseCover.checked) { coverFile = null; $('#cover-preview', root).innerHTML = `<img src="${esc(defaults.lastCover.url)}" alt="">`; }
        else if (!coverFile) $('#cover-preview', root).innerHTML = `${icon('camera')}<span>Add cover art</span><small class="dim">Optional. Square works best.</small>`;
      });

      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        if (!draft) return formError(form, 'Choose an audio file first');
        if (!form.genre.value) return formError(form, 'Pick a genre');
        publish.disabled = true;
        try {
          await api(`/api/mixes/${draft.id}`, { method: 'PATCH', body: { title: form.title.value, genre: form.genre.value, description: form.description.value, tracklist: form.tracklist.value, eventId: form.eventId?.value || null } });
          if (coverFile) await uploadFile(`/api/mixes/${draft.id}/cover`, coverFile);
          else if (form.reuseCover?.checked) await api(`/api/mixes/${draft.id}/cover-from/${defaults.lastCover.mixId}`, { method: 'POST' });
          const r = await api(`/api/mixes/${draft.id}/publish`, { method: 'POST' });
          if (!r.waiting) return finish();
          publishing = true;
          publish.textContent = 'Publishing when the upload finishes…';
          toast('Saved. It goes live as soon as the upload finishes. Keep this tab open.');
        } catch (err) {
          formError(form, err.message);
          publish.disabled = false;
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
  const { events: nights } = await api('/api/studio/nights');
  const draft = m.status !== 'live';
  const hasAudio = !!m.audioUrl && !r.upload;
  const pct = r.upload ? Math.floor((r.upload.received / r.upload.total) * 100) : 0;
  const draftBox = !draft ? ''
    : hasAudio ? `<div class="todo"><div><strong>Ready to publish</strong><p class="dim small">The audio is in. Publish when you’re happy with the details.</p></div><button class="btn primary sm" type="button" id="publish-now">Publish</button></div>`
    : r.upload ? `<div class="todo"><div><strong>Upload paused at ${pct}%</strong><p class="dim small">Choose <b>${esc(r.upload.name || 'the same file')}</b> again and it carries on from where it stopped.${r.publishWanted ? ' It goes live when it finishes.' : ''}</p></div><label class="btn sm">Resume upload<input type="file" name="audio" accept="audio/*" hidden></label></div>`
    : `<div class="todo"><div><strong>No audio yet</strong><p class="dim small">Upload the file to finish this draft.</p></div><label class="btn sm">Upload audio<input type="file" name="audio" accept="audio/*" hidden></label></div>`;
  return {
    title: `Edit ${m.title} · Cueup`,
    html: `<header class="page-head"><div class="eyebrow"><a href="/studio">Studio</a></div><h1>${draft ? 'Finish your draft' : 'Edit mix'}</h1></header>
      <form id="edit" class="upload-grid">
        <div class="cover-pick"><label class="cover-drop"><input type="file" name="cover" accept="image/jpeg,image/png,image/webp" hidden><span id="cover-preview">${cover(m)}</span></label><small class="dim">Click to replace cover art</small></div>
        <div class="form">
          ${draftBox}
          <div class="progress" hidden><div class="progress-bar"><i></i></div><span class="dim small" id="progress-label"></span></div>
          <label class="field"><span>Title</span><input name="title" value="${esc(m.title)}" maxlength="90" required></label>
          <label class="field"><span>Genre</span><select name="genre">${GENRES.map(g => `<option value="${g.id}" ${m.genre === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
          ${recordedAtField(nights, m.recordedAt?.id || '')}
          ${tracklistField(tracklistText(m.tracks))}
          <label class="field"><span>Description</span><textarea name="description" rows="3" maxlength="1500">${esc(m.description || '')}</textarea></label>
          <p class="form-error" hidden></p>
          <div class="cta-row"><button class="btn primary" type="submit">Save</button>${draft ? '' : `<a class="btn" href="/mix/${m.id}">View</a>`}<button class="btn danger" type="button" id="delete">${icon('trash')}Delete</button></div>
        </div>
      </form>`,
    after(root) {
      const form = $('#edit', root);
      bindTracklist(form, () => m.duration);
      const save = () => api(`/api/mixes/${m.id}`, { method: 'PATCH', body: { title: form.title.value, genre: form.genre.value, description: form.description.value, tracklist: form.tracklist.value, ...(form.eventId && { eventId: form.eventId.value || null }) } });
      form.cover.addEventListener('change', async () => {
        const f = form.cover.files[0];
        if (!f) return;
        try { await uploadFile(`/api/mixes/${m.id}/cover`, f); $('#cover-preview', root).innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; toast('Cover updated'); }
        catch (err) { toast(err.message); }
      });
      form.audio?.addEventListener('change', async () => {
        const f = form.audio.files[0];
        if (!f) return;
        if (r.upload && (f.size !== r.upload.total || (r.upload.name && f.name !== r.upload.name)) && !confirm('That isn’t the same file as before, so the upload will start again from the beginning. Carry on?')) return;
        const prog = $('.progress', root), bar = $('.progress-bar i', root), label = $('#progress-label', root);
        prog.hidden = false;
        try {
          computePeaks(f).then(peaks => peaks && api(`/api/mixes/${m.id}`, { method: 'PATCH', body: { peaks } }).catch(() => {}));
          const res = await uploadResumable(m.id, f, p => { bar.style.width = (p * 100).toFixed(1) + '%'; label.textContent = `Uploading… ${Math.round(p * 100)}%`; },
            { onWaiting: w => w && (label.textContent = 'Connection lost. Waiting to carry on…') });
          if (res.mix?.status === 'live') { toast('Your mix is live'); window.cueup.go(`/mix/${m.id}?card=1`); }
          else { toast('Audio uploaded'); window.cueup.go(`/studio/edit/${m.id}`, { replace: true }); }
        } catch (err) { label.textContent = err.message; }
      });
      $('#publish-now', root)?.addEventListener('click', async () => {
        formError(form, '');
        try { await save(); await api(`/api/mixes/${m.id}/publish`, { method: 'POST' }); toast('Your mix is live 🎉'); window.cueup.go(`/mix/${m.id}?card=1`); }
        catch (err) { formError(form, err.message); }
      });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        try {
          await save();
          toast('Saved');
          window.cueup.go(draft ? '/studio' : `/mix/${m.id}`);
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
          <h2>Links</h2>
          <label class="field"><span>Instagram</span><input name="instagram" value="${esc(d.links.instagram)}" placeholder="https://instagram.com/…"></label>
          <label class="field"><span>SoundCloud</span><input name="soundcloud" value="${esc(d.links.soundcloud)}" placeholder="https://soundcloud.com/…"></label>
          <label class="field"><span>Website</span><input name="website" value="${esc(d.links.website)}" placeholder="https://…"></label>
        </section>
        <section class="form-card">
          <h2>Bookings <small class="dim">(optional)</small></h2>
          <label class="toggle"><input type="checkbox" name="bookable" ${d.bookable ? 'checked' : ''}><span class="toggle-ui"></span><span><b>Show a booking contact</b><br><span class="dim small">Adds a small “get in touch” link to your profile.</span></span></label>
          <label class="field"><span>Booking email or link</span><input name="booking" value="${esc(d.links.booking)}" placeholder="bookings@you.com"></label>
        </section>
        <p class="form-error" hidden></p>
        <div class="cta-row"><button class="btn primary lg" type="submit">Save profile</button><a class="btn lg" href="/u/${esc(session.me.handle)}">View profile</a></div>
      </form>`,
    after(root) {
      bindChips(root);
      const form = $('#djp', root);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        formError(form, '');
        try {
          const { user } = await api('/api/me', { method: 'PATCH', body: { dj: {
            bio: form.bio.value, genres: chipValues(form), bookable: form.bookable.checked,
            links: { booking: form.booking.value, instagram: form.instagram.value, soundcloud: form.soundcloud.value, website: form.website.value },
          } } });
          setMe(user);
          toast('Profile saved');
          window.cueup.go('/studio');
        } catch (err) { formError(form, err.message); }
      });
    },
  };
}

/* ---------- company & legal ----------
   Plain-language placeholders so the footer links work. The legal pages are templates: have a lawyer
   review and complete them (company name, address, governing law) before launch. */

const CONTACT = 'hello@cueup.example';
const LEGAL_NOTE = '<p class="legal-note">Template for launch. This page needs review by a qualified lawyer before Cueup goes live.</p>';
const infoPage = (title, updated, body, legal = true) => ({
  title: `${title} · Cueup`,
  html: `<article class="info-page">
    <header class="page-head"><h1>${title}</h1>${updated ? `<p class="dim">Last updated ${updated}</p>` : ''}</header>
    ${legal ? LEGAL_NOTE : ''}
    ${body}
  </article>`,
});
const updated = new Date(2026, 8, 29).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export const viewAbout = () => infoPage('About Cueup', '', `
  <p class="lead">Cueup is the home of DJ mixes: full sets from DJs in every scene, DJs streaming live, and the parties they’re playing next.</p>
  <h2>For listeners</h2><p>Stream hour-long mixes with tracklists you can jump around in, follow the DJs you love, watch them live, and find events near you.</p>
  <h2>For DJs</h2><p>Upload your mixes, go live from your own setup, post your events and grow a following. <a class="link" href="/join?dj=1">Join as a DJ</a>.</p>`, false);

export const viewContact = () => infoPage('Contact', '', `
  <p class="lead">We’d love to hear from you.</p>
  <ul class="info-list">
    <li><strong>General and support:</strong> <a class="link" href="mailto:${CONTACT}">${CONTACT}</a></li>
    <li><strong>DJs and partnerships:</strong> <a class="link" href="mailto:djs@cueup.example">djs@cueup.example</a></li>
    <li><strong>Copyright and takedowns:</strong> see our <a class="link" href="/copyright">copyright policy</a></li>
    <li><strong>Press:</strong> <a class="link" href="mailto:press@cueup.example">press@cueup.example</a></li>
  </ul>`, false);

export const viewTerms = () => infoPage('Terms of Service', updated, `
  <h2>1. Agreement</h2><p>By using Cueup you agree to these terms. If you don’t agree, please don’t use the service.</p>
  <h2>2. Accounts</h2><p>You must be old enough to use the service in your country and give accurate information. You’re responsible for activity on your account.</p>
  <h2>3. Your content</h2><p>You keep ownership of what you upload. You give Cueup a licence to host, stream and display it so the service works. You confirm you have the rights needed for anything you upload, including the recordings in your mixes.</p>
  <h2>4. Acceptable use</h2><p>No unlawful, infringing, hateful or harassing content, no spam, and no attempts to disrupt the service or other users.</p>
  <h2>5. Live streams and events</h2><p>DJs are responsible for their live streams and the accuracy of events they post. Cueup doesn’t sell tickets and isn’t responsible for third-party events.</p>
  <h2>6. Termination</h2><p>We may suspend or remove accounts or content that break these terms.</p>
  <h2>7. Disclaimers and liability</h2><p>The service is provided “as is”. To the extent the law allows, Cueup isn’t liable for indirect or consequential losses.</p>
  <h2>8. Changes</h2><p>We may update these terms and will tell you about significant changes.</p>
  <h2>9. Contact</h2><p><a class="link" href="mailto:${CONTACT}">${CONTACT}</a></p>`);

export const viewPrivacy = () => infoPage('Privacy Policy', updated, `
  <h2>What we collect</h2><p>Account details (name, email, city), what you play, heart, follow, comment on and RSVP to, and technical data needed to run the service.</p>
  <h2>How we use it</h2><p>To run Cueup, personalise what you see (such as new mixes from DJs you follow and events near you), show your activity to friends where the product says so, and keep the service safe.</p>
  <h2>What others can see</h2><p>Your profile, what you’re listening to, your hearts and the events you’re going to are visible to other users.</p>
  <h2>Location</h2><p>We use the city you choose. If you tap “Use my location”, your device’s location is used once to pick the nearest city and isn’t stored.</p>
  <h2>Your rights</h2><p>You can access, correct or delete your data. Contact <a class="link" href="mailto:${CONTACT}">${CONTACT}</a>.</p>
  <h2>Retention</h2><p>We keep data while your account is active and delete it within a reasonable period after you close it, unless the law requires otherwise.</p>`);

export const viewCookies = () => infoPage('Cookie Policy', updated, `
  <h2>Essential</h2><p>A single session cookie keeps you signed in. It’s required for the service to work.</p>
  <h2>Stored in your browser</h2><p>Your theme choice, volume, and where you left off in mixes are saved in your browser’s local storage. They never leave your device.</p>
  <h2>Third parties</h2><p>Maps load tiles from OpenStreetMap, and fonts come from Google Fonts. These services may receive your IP address when they load.</p>
  <h2>No advertising cookies</h2><p>Cueup doesn’t use advertising or cross-site tracking cookies.</p>`);

export const viewCopyright = () => ({
  ...infoPage('Copyright & Takedowns', updated, `
  <p class="lead">DJ mixes contain other artists’ recordings. We respect creators’ rights and act quickly on valid notices.</p>
  <h2>Send a takedown notice</h2>
  <p>If you own the rights (or act for someone who does) to music in a mix on Cueup and didn’t allow it, fill this in. You don’t need an account. We review notices by hand and email you when it’s done.</p>
  <form id="takedown" class="form form-card">
    <label class="field"><span>Link to the mix on Cueup</span><input name="url" required placeholder="${esc(location.origin)}/mix/…"></label>
    <label class="field"><span>What do you own, and how is it being used?</span><textarea name="work" rows="4" required maxlength="1000" placeholder="e.g. “Midnight Run” by Ayo Grey (Velvet Records), played from 34:10 to 39:50"></textarea></label>
    <div class="two">
      <label class="field"><span>Your full name</span><input name="name" autocomplete="name" required maxlength="100"></label>
      <label class="field"><span>Company or label <span class="dim">(optional)</span></span><input name="organisation" autocomplete="organization" maxlength="120"></label>
    </div>
    <label class="field"><span>Your email</span><input name="email" type="email" autocomplete="email" required></label>
    <label class="check"><input type="checkbox" name="goodFaith" required><span>I believe in good faith that this use isn’t authorised by the rights owner, their agent or the law.</span></label>
    <label class="check"><input type="checkbox" name="accurate" required><span>This notice is accurate, and I own or am authorised to act for the owner of the rights involved.</span></label>
    <label class="field"><span>Signature <span class="dim">(type your full name)</span></span><input name="signature" required maxlength="100"></label>
    <p class="form-error" hidden></p>
    <button class="btn primary" type="submit">Send notice</button>
  </form>
  <h2>Counter-notices</h2><p>If your mix was removed by mistake, reply to the removal email with your explanation and we’ll look again.</p>
  <h2>Repeat infringers</h2><p>Each mix removed after a valid notice is a strike against the DJ’s account. Accounts with three strikes are closed.</p>
  <h2>Official recordings</h2><p>Mixes marked “Official recording” were posted by the host or lineup of that night. That shows the DJ played the set; it doesn’t mean the music in it is licensed.</p>`),
  after(root) {
    const form = $('#takedown', root);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      formError(form, '');
      const f = new FormData(form);
      try {
        await api('/api/copyright', { method: 'POST', body: { url: f.get('url'), work: f.get('work'), name: f.get('name'), organisation: f.get('organisation'), email: f.get('email'), signature: f.get('signature'), goodFaith: form.goodFaith.checked, accurate: form.accurate.checked } });
        form.outerHTML = `<div class="notice">${icon('shield')}<div><strong>Notice received</strong><p class="dim small">We’ve emailed a copy to ${esc(f.get('email'))} and will review it shortly.</p></div></div>`;
      } catch (err) { formError(form, err.message); }
    });
  },
});

export function viewNotFound(text = 'That page doesn’t exist.') {
  return { title: 'Not found · Cueup', html: emptyState('Nothing here', esc(text), '<a class="btn primary" href="/">Go home</a>') };
}

