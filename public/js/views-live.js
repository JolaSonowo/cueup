/* Live: a vertical, swipeable feed of DJs streaming now, and the DJ "Go live" page. */
import { GENRES } from './shared.js';
import { api, session } from './api.js';
import { SynthPlayer, getAnalyser } from './engine.js';
import { pause as pauseMain, isPlaying } from './player.js';
import { LiveViewer, LiveBroadcaster, clientId, captureConstraints, connect } from './live.js';
import { $, $$, esc, icon, cover, avatar, fmtCount, timeAgo, genreName, followBtn, emptyState, toast, requireAuth } from './ui.js';

const FAKE_NAMES = ['Tolu', 'Maya', 'Dele', 'Chidi', 'Zanele', 'Sam', 'Kwame', 'Lena', 'Priya', 'Marcus', 'Yuki', 'Inès', 'Femi', 'Ama', 'Jay', 'Nia'];
const FAKE_CHAT = ['🔥🔥🔥', 'Wheel it up!', 'ID on this one?', 'Greetings from Lagos 🇳🇬', 'This transition!!', 'Tune!', 'Sending love from London', 'Rewind 🔁', 'Big up the DJ', 'Joburg in the building', 'Who else is dancing in their kitchen', 'Vibes are immaculate', 'Play it again!', 'First time here, loving this', '🙌🙌', 'The bassline 😮‍💨', 'Need this on the platform ASAP'];

const trackAt = (mix, t) => { let i = -1; mix.tracks.forEach((x, k) => { if (x.start <= t) i = k; }); return mix.tracks[i]; };

function slide(l) {
  return `<section class="lslide" data-live-id="${esc(l.id)}">
    <div class="lstage">
      <div class="lstage-bg">${l.mix ? cover(l.mix) : `<div class="art gen" style="--c1:#c8f73d;--c2:#7b6bff;--c3:#101014"></div>`}</div>
      ${l.demo || !l.video ? `<div class="lstage-avatar">${avatar(l.dj, 'xl')}</div><canvas class="lviz"></canvas>` : ''}
      ${l.demo ? '' : `<video class="lvideo" playsinline autoplay></video><div class="lwait">Connecting to ${esc(l.dj.name)}…</div>`}
      <div class="lshade"></div>
    </div>
    <header class="ltop">
      <a href="/u/${esc(l.dj.handle)}" class="ldj">${avatar(l.dj, 'md')}<span><strong>${esc(l.dj.name)}</strong><small>${esc(genreName(l.genre))} · live for ${timeAgo(l.startedAt).replace(' ago', '')}</small></span></a>
      ${followBtn(l.dj, 'sm')}
      <span class="lbadges"><span class="live-pill"><i></i>Live</span><span class="lviewers">${icon('user')}<b>${fmtCount(l.viewers)}</b></span></span>
    </header>
    <div class="lright">
      <button class="lact" data-live-heart aria-label="Send love">${icon('heartFill')}<span>Love</span></button>
      <button class="lact" data-live-chat aria-label="Chat">${icon('comment')}<span>Chat</span></button>
      <button class="lact" data-share="/live/${esc(l.id)}" aria-label="Share">${icon('share')}<span>Share</span></button>
      ${l.mix ? `<a class="lact" href="/mix/${l.mix.id}" aria-label="Open the mix">${icon('disc')}<span>Mix</span></a>` : ''}
    </div>
    <div class="lbottom">
      <div class="lchat" aria-live="polite"></div>
      <div class="ltitle"><strong>${esc(l.title)}</strong><span class="lnow"></span></div>
      ${session.me ? `<form class="lcompose"><input name="text" maxlength="200" placeholder="Say something…" autocomplete="off" aria-label="Chat message"><button class="icon-btn sm" aria-label="Send">${icon('chev')}</button></form>`
        : `<a class="lcompose guest" href="/join">Join Cueup to chat</a>`}
    </div>
    <div class="lhearts" aria-hidden="true"></div>
    <button class="lunmute" hidden>${icon('vol')}Tap for sound</button>
  </section>`;
}

function floatHeart(box) {
  const h = document.createElement('span');
  h.className = 'fheart';
  h.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 60)}px`);
  h.style.setProperty('--hue', `${Math.round(Math.random() * 60) - 10}deg`);
  h.innerHTML = icon('heartFill');
  box.appendChild(h);
  setTimeout(() => h.remove(), 2600);
}

function addChat(box, msg) {
  const el = document.createElement('div');
  el.className = 'lmsg';
  el.innerHTML = `${avatar(msg.user, 'xs')}<span><b>${esc(msg.user.name)}</b> ${esc(msg.text)}</span>`;
  box.appendChild(el);
  while (box.children.length > 7) box.firstElementChild.remove();
}

export async function viewLive({ id, query }) {
  const r = await api('/api/live');
  const tab = query.get('tab') === 'following' ? 'following' : 'foryou';
  let lives = tab === 'following' ? r.lives.filter(l => r.following.includes(l.id)) : r.lives;
  let missing = false;
  if (id) {
    const i = lives.findIndex(l => l.id === id);
    if (i > 0) lives.unshift(lives.splice(i, 1)[0]);
    else if (i < 0) {
      const any = r.lives.find(l => l.id === id);
      if (any) lives = [any, ...lives]; else missing = true;
    }
  }
  const followingSet = new Set(r.following);
  const tabs = `<div class="seg ltabs"><a href="/live" class="${tab === 'foryou' ? 'on' : ''}">For you</a><a href="/live?tab=following" class="${tab === 'following' ? 'on' : ''}">Following${r.following.length ? ` <span class="count">${r.following.length}</span>` : ''}</a></div>`;
  return {
    title: 'Live · Cueup',
    html: `<div class="live-page">
      <aside class="live-side">
        <h1>Live</h1>
        ${tabs}
        <div class="live-list">${lives.map(l => `<button class="lrow ${followingSet.has(l.id) ? 'fol' : ''}" data-live-jump="${esc(l.id)}">
          <span class="lrow-av">${avatar(l.dj, 'md')}</span>
          <span class="lrow-main"><strong>${esc(l.dj.name)}</strong><small>${esc(l.title)}</small></span>
          <span class="lrow-v">${icon('user')}${fmtCount(l.viewers)}</span></button>`).join('')}</div>
        ${session.me?.dj ? `<a class="btn primary wide" href="/studio/live">${icon('camera')}Go live</a>` : ''}
      </aside>
      <div class="live-main">
        <div class="ltabs-mobile">${tabs}</div>
        ${missing ? '<p class="live-note">That live has ended. Here’s who’s on now.</p>' : ''}
        ${lives.length ? `<div class="live-feed" id="live-feed">${lives.map(slide).join('')}</div>`
          : emptyState(tab === 'following' ? 'None of your DJs are live' : 'No one’s live right now', tab === 'following' ? 'We’ll let you know when someone you follow goes live.' : 'Check back soon.', tab === 'following' ? '<a class="btn primary" href="/live">See who’s live</a>' : '')}
      </div>
    </div>`,
    after(root) {
      if (!lives.length) return;
      if (isPlaying()) pauseMain();
      const byId = new Map(lives.map(l => [l.id, l]));
      let active = null;

      function deactivate() {
        if (!active) return;
        const a = active;
        active = null;
        a.viewer.leave();
        a.synth?.destroy();
        clearInterval(a.fake);
        clearInterval(a.nowTimer);
        cancelAnimationFrame(a.raf);
        const v = $('.lvideo', a.el);
        if (v) { v.srcObject = null; }
      }

      function activate(el) {
        const l = byId.get(el.dataset.liveId);
        if (!l || active?.el === el) return;
        deactivate();
        const chat = $('.lchat', el), hearts = $('.lhearts', el), viewersEl = $('.lviewers b', el), unmute = $('.lunmute', el);
        chat.innerHTML = '';
        const a = active = { el, l };
        a.viewer = new LiveViewer(l, {
          onChat: m => addChat(chat, m),
          onViewers: n => { viewersEl.textContent = fmtCount(n); },
          onHeart: () => floatHeart(hearts),
          onEnded: () => { $('.lwait', el)?.remove(); $('.ltitle strong', el).textContent = 'This live has ended'; toast(`${l.dj.name} ended the live`); },
          onStream: stream => {
            const v = $('.lvideo', el);
            if (!v || active !== a) return;
            v.srcObject = stream;
            $('.lwait', el)?.remove();
            el.classList.toggle('audio-only', !stream.getVideoTracks().length);
            v.muted = false;
            v.play().catch(() => { v.muted = true; v.play().catch(() => {}); unmute.hidden = false; });
          },
        });
        a.viewer.join().catch(err => toast(err.message));

        if (l.demo && l.mix) {
          // Everyone hears the same moment: position is time since the set started.
          const at = ((Date.now() - l.startedAt) / 1000) % l.mix.duration;
          a.synth = new SynthPlayer(l.mix);
          a.synth.seek(at);
          a.synth.play();
          if (getAnalyser()?.context.state !== 'running') unmute.hidden = false;
          const nowEl = $('.lnow', el);
          const showNow = () => { const t = trackAt(l.mix, a.synth.currentTime); nowEl.textContent = t ? `Now playing: ${t.artist ? t.artist + ' – ' : ''}${t.title}` : ''; };
          showNow();
          a.nowTimer = setInterval(showNow, 3000);
          // Demo rooms get some simulated crowd chatter alongside real chat.
          const tick = () => {
            if (active !== a) return;
            if (Math.random() < 0.55) addChat(chat, { user: { id: 'f' + Math.random(), name: FAKE_NAMES[Math.floor(Math.random() * FAKE_NAMES.length)] }, text: FAKE_CHAT[Math.floor(Math.random() * FAKE_CHAT.length)] });
            for (let i = 0; i < Math.floor(Math.random() * 3); i++) setTimeout(() => floatHeart(hearts), i * 180);
          };
          tick();
          a.fake = setInterval(tick, 2400);
        }
        const canvas = $('.lviz', el);
        if (canvas) {
          const ctx = canvas.getContext('2d');
          let freq;
          const draw = () => {
            if (active !== a) return;
            const an = getAnalyser();
            const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio || 1;
            if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);
            if (an && l.demo) {
              freq ||= new Uint8Array(an.frequencyBinCount);
              an.getByteFrequencyData(freq);
              const bars = 48, bw = w / bars;
              for (let i = 0; i < bars; i++) {
                const v = freq[Math.floor(Math.pow(i / bars, 1.6) * freq.length * 0.7)] / 255;
                const bh = Math.max(3, v * v * h * 0.38);
                ctx.fillStyle = `rgba(200, 247, 61, ${0.25 + v * 0.55})`;
                ctx.fillRect(i * bw + 2, h - bh, bw - 4, bh);
              }
            }
            a.raf = requestAnimationFrame(draw);
          };
          draw();
        }
      }

      const feed = $('#live-feed', root);
      const io = new IntersectionObserver(entries => {
        for (const e of entries) if (e.isIntersecting && e.intersectionRatio >= 0.6) activate(e.target);
      }, { root: feed, threshold: [0.6] });
      for (const s of $$('.lslide', feed)) io.observe(s);

      let lastHeart = 0;
      const sendHeart = el => {
        floatHeart($('.lhearts', el));
        if (Date.now() - lastHeart < 250) return;
        lastHeart = Date.now();
        api(`/api/live/${encodeURIComponent(el.dataset.liveId)}/heart`, { method: 'POST', body: { clientId } }).catch(() => {});
      };
      root.addEventListener('click', e => {
        const s = e.target.closest('.lslide');
        const jump = e.target.closest('[data-live-jump]');
        if (jump) { $(`.lslide[data-live-id="${CSS.escape(jump.dataset.liveJump)}"]`, feed)?.scrollIntoView({ behavior: 'smooth' }); return; }
        if (!s) return;
        if (e.target.closest('[data-live-heart]')) sendHeart(s);
        else if (e.target.closest('[data-live-chat]')) { if (requireAuth('Chat with the DJ')) $('.lcompose input', s)?.focus(); }
        else if (e.target.closest('.lunmute')) {
          getAnalyser()?.context.resume();
          const v = $('.lvideo', s);
          if (v) { v.muted = false; v.play().catch(() => {}); }
          e.target.closest('.lunmute').hidden = true;
        }
      });
      root.addEventListener('dblclick', e => { const s = e.target.closest('.lstage'); if (s) sendHeart(s.closest('.lslide')); });
      root.addEventListener('submit', async e => {
        const form = e.target.closest('.lcompose');
        if (!form) return;
        e.preventDefault();
        const text = form.text.value.trim();
        if (!text) return;
        form.text.value = '';
        try { await api(`/api/live/${encodeURIComponent(form.closest('.lslide').dataset.liveId)}/chat`, { method: 'POST', body: { clientId, text } }); }
        catch (err) { toast(err.message); }
      });
      // Keyboard: up/down to move between lives, like swiping.
      const keys = e => {
        if (e.target.closest('input, textarea') || !['ArrowDown', 'ArrowUp', 'j', 'k'].includes(e.key)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        feed.scrollBy({ top: (e.key === 'ArrowDown' || e.key === 'j' ? 1 : -1) * feed.clientHeight, behavior: 'smooth' });
      };
      document.addEventListener('keydown', keys, true);
      (root._cleanup ||= []).push(() => { io.disconnect(); deactivate(); document.removeEventListener('keydown', keys, true); });
    },
  };
}

/* ---------- DJ: go live ---------- */

export async function viewGoLive() {
  if (!session.me.dj) return { title: 'Go live · Cueup', html: emptyState('Are you a DJ?', 'Turn on a DJ profile to go live.', '<button class="btn primary lg" data-become-dj>Become a DJ</button>') };
  const d = session.me.dj;
  return {
    title: 'Go live · Cueup',
    html: `<header class="page-head"><div class="eyebrow"><a href="/studio">Studio</a></div><h1>Go live</h1><p class="dim">Your followers get a notification the moment you start.</p></header>
      <div class="golive">
        <div class="golive-stage lslide" id="gl-stage">
          <div class="lstage">
            <video id="gl-video" class="lvideo" playsinline muted autoplay></video>
            <div class="lstage-avatar gl-audio-only">${avatar(session.me, 'xl')}</div>
            <div class="gl-placeholder" id="gl-ph">${icon('camera')}<span>Allow camera and microphone to preview</span></div>
            <div class="lshade"></div>
          </div>
          <header class="ltop"><span class="lbadges"><span class="live-pill" id="gl-live" hidden><i></i>Live</span><span class="lviewers" id="gl-viewers" hidden>${icon('user')}<b>0</b></span></span></header>
          <div class="lbottom"><div class="lchat" id="gl-chat"></div></div>
          <div class="lhearts" id="gl-hearts"></div>
        </div>
        <form class="form golive-form" id="gl-form">
          <section class="form-card">
            <label class="field"><span>Title</span><input name="title" maxlength="80" placeholder="e.g. Sunday warm-up, taking requests" value=""></label>
            <label class="field"><span>Genre</span><select name="genre">${GENRES.map(g => `<option value="${g.id}" ${d.genres[0] === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
          </section>
          <section class="form-card">
            <label class="field"><span>Camera</span><select id="gl-cam"><option value="">Default camera</option><option value="none">No camera (sound only)</option></select></label>
            <label class="field"><span>Sound from</span><select id="gl-mic"><option value="">Default input</option></select>
              <small class="dim">Pick your mixer or audio interface. We switch off echo cancelling and noise suppression so your mix sounds like it should.</small></label>
            <div class="meter" aria-label="Input level"><i id="gl-meter"></i></div>
          </section>
          <p class="form-error" hidden></p>
          <div class="cta-row">
            <button class="btn primary lg" type="submit" id="gl-start" disabled>${icon('camera')}Go live</button>
            <button class="btn danger lg" type="button" id="gl-end" hidden>End live</button>
          </div>
        </form>
      </div>`,
    async after(root) {
      const video = $('#gl-video', root), camSel = $('#gl-cam', root), micSel = $('#gl-mic', root), form = $('#gl-form', root);
      const startBtn = $('#gl-start', root), endBtn = $('#gl-end', root), stage = $('#gl-stage', root);
      const err = msg => { const el = $('.form-error', form); el.textContent = msg; el.hidden = !msg; };
      let stream = null, caster = null, meterCtx = null, raf = 0;
      connect();

      function meter(s) {
        cancelAnimationFrame(raf);
        meterCtx?.close();
        const track = s.getAudioTracks()[0];
        if (!track) return;
        meterCtx = new AudioContext();
        const an = meterCtx.createAnalyser();
        an.fftSize = 512;
        meterCtx.createMediaStreamSource(new MediaStream([track])).connect(an);
        const buf = new Float32Array(an.fftSize), bar = $('#gl-meter', root);
        const loop = () => {
          an.getFloatTimeDomainData(buf);
          let peak = 0;
          for (const v of buf) peak = Math.max(peak, Math.abs(v));
          bar.style.width = Math.min(100, peak * 140) + '%';
          bar.classList.toggle('hot', peak > 0.9);
          raf = requestAnimationFrame(loop);
        };
        loop();
      }

      async function acquire() {
        const wantVideo = camSel.value !== 'none';
        const next = await navigator.mediaDevices.getUserMedia(captureConstraints({ videoId: wantVideo ? camSel.value : null, audioId: micSel.value, video: wantVideo }));
        const old = stream;
        stream = next;
        video.srcObject = stream;
        stage.classList.toggle('audio-only', !wantVideo);
        $('#gl-ph', root).hidden = true;
        meter(stream);
        if (caster) {
          caster.stream = stream;
          for (const t of stream.getTracks()) caster.replaceTrack(t);
        }
        old?.getTracks().forEach(t => t.stop());
        startBtn.disabled = false;
      }

      async function listDevices() {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const fill = (sel, kind, keep) => {
          const cur = sel.value;
          sel.innerHTML = keep + devs.filter(x => x.kind === kind).map((x, i) => `<option value="${esc(x.deviceId)}">${esc(x.label || `${kind === 'videoinput' ? 'Camera' : 'Input'} ${i + 1}`)}</option>`).join('');
          sel.value = [...sel.options].some(o => o.value === cur) ? cur : sel.options[0].value;
        };
        fill(camSel, 'videoinput', '<option value="">Default camera</option><option value="none">No camera (sound only)</option>');
        fill(micSel, 'audioinput', '<option value="">Default input</option>');
      }

      if (!navigator.mediaDevices?.getUserMedia) { err('This browser can’t go live. Try Chrome, Edge or Safari.'); return; }
      try { await acquire(); await listDevices(); }
      catch {
        $('#gl-ph span', root).textContent = 'Camera or microphone blocked. Allow access in your browser settings, or pick “No camera”.';
        startBtn.disabled = true;
      }
      camSel.addEventListener('change', () => acquire().catch(e => err(e.message)));
      micSel.addEventListener('change', () => acquire().catch(e => err(e.message)));

      form.addEventListener('submit', async e => {
        e.preventDefault();
        err('');
        if (!stream) return err('Allow camera or microphone first');
        startBtn.disabled = true;
        caster = new LiveBroadcaster(stream, {
          onViewers: n => { $('#gl-viewers b', root).textContent = fmtCount(n); },
          onChat: m => addChat($('#gl-chat', root), m),
          onHeart: () => floatHeart($('#gl-hearts', root)),
        });
        try {
          await caster.start({ title: form.title.value, genre: form.genre.value });
          stage.classList.add('is-live');
          $('#gl-live', root).hidden = false;
          $('#gl-viewers', root).hidden = false;
          startBtn.hidden = true;
          endBtn.hidden = false;
          form.title.disabled = form.genre.disabled = true;
          toast('You’re live. Your followers have been notified.');
        } catch (e2) { caster = null; startBtn.disabled = false; err(e2.message); }
      });

      const stop = async () => {
        if (!caster) return;
        await caster.end();
        caster = null;
        stage.classList.remove('is-live');
        $('#gl-live', root).hidden = true;
        $('#gl-viewers', root).hidden = true;
        startBtn.hidden = false;
        startBtn.disabled = false;
        endBtn.hidden = true;
        form.title.disabled = form.genre.disabled = false;
      };
      endBtn.addEventListener('click', async () => { await stop(); toast('Live ended'); });
      const beforeUnload = e => { if (caster) { e.preventDefault(); e.returnValue = ''; } };
      window.addEventListener('beforeunload', beforeUnload);
      (root._cleanup ||= []).push(() => {
        stop();
        window.removeEventListener('beforeunload', beforeUnload);
        cancelAnimationFrame(raf);
        meterCtx?.close();
        stream?.getTracks().forEach(t => t.stop());
      });
    },
  };
}

