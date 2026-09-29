/* Cueup server: JSON API, audio/cover uploads, and the web app. No dependencies beyond Node itself.
   Data lives in data/db.json and data/media/. Delete the data folder to reset to the demo world. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { GENRES, GENRE_INDEX, CITY_INDEX, distanceKm, venueCoords, rng, pick } from '../public/js/shared.js';
import { seed } from './seed.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA, 'db.json');
const AUDIO_DIR = path.join(DATA, 'media', 'audio');
const COVER_DIR = path.join(DATA, 'media', 'covers');
const PORT = Number(process.env.PORT) || 3000;
const DEMO = process.env.DEMO !== '0';
const DAY = 86400000;
const MAX_AUDIO = 600 * 1024 * 1024;
const MAX_COVER = 8 * 1024 * 1024;
const AUDIO_EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/ogg': 'ogg', 'audio/webm': 'webm' };
const COVER_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.webm': 'audio/webm' };

/* ---------- storage ---------- */

fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(COVER_DIR, { recursive: true });
let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : seed();

const todayStr = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

// Upgrades. If nobody has signed up yet, just rebuild the demo world from the latest seed.
const SEED_VERSION = 3;
if ((db.version || 1) < SEED_VERSION && db.users.every(u => u.demo)) db = seed();
// v1 stored "gigs" on DJ profiles; v2 has first-class events with RSVPs.
if ((db.version || 1) < 2) {
  db.events = []; db.rsvps = [];
  for (const u of db.users) {
    for (const g of u.dj?.gigs || []) {
      const id = crypto.randomBytes(8).toString('base64url');
      db.events.push({ id, title: `${u.name} live`, hostId: u.id, lineup: [u.id], genre: u.dj.genres[0] || 'house', date: g.date, time: '22:00', venue: g.venue, city: g.city, ...venueCoords(g.city, id), price: '', link: g.link || '', description: '', baseGoing: 0, demo: !!g.demo, createdAt: Date.now() });
    }
    if (u.dj) delete u.dj.gigs;
  }
  db.version = 2;
}
// v3 retired Lo-Fi in favour of club genres; move anything tagged with it to Deep House.
if ((db.version || 1) < 3) {
  const fix = g => (g === 'lofi' ? 'deep-house' : g);
  for (const m of db.mixes) m.genre = fix(m.genre);
  for (const e of db.events) e.genre = fix(e.genre);
  for (const u of db.users) { u.genres = [...new Set(u.genres.map(fix))]; if (u.dj) u.dj.genres = [...new Set(u.dj.genres.map(fix))]; }
  db.version = 3;
}
// Keep demo events in the future so the Events page never goes empty.
for (const e of db.events) while (e.demo && e.date < todayStr()) e.date = addDays(e.date, 28);

let saveTimer;
function flush() {
  clearTimeout(saveTimer);
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 250); };
flush();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flush(); process.exit(0); });

/* ---------- helpers ---------- */

const newId = () => crypto.randomBytes(8).toString('base64url');
const now = () => Date.now();
const userById = id => db.users.find(u => u.id === id);
const userByHandle = h => db.users.find(u => u.handle === h);
const mixById = id => db.mixes.find(m => m.id === id);
const isLive = m => m.status === 'live';
const liveMixes = () => db.mixes.filter(isLive);

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') };
}
function checkPassword(u, pw) {
  const { hash } = hashPassword(pw, u.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(u.hash, 'hex'));
}

function uniqueHandle(name) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 24) || 'user';
  let h = base, n = 1;
  while (userByHandle(h) || ['me', 'settings', 'studio'].includes(h)) h = `${base}-${++n}`;
  return h;
}

const str = (v, max, min = 0) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < min || s.length > max) fail(400, min ? `Must be ${min}-${max} characters` : `Must be under ${max} characters`);
  return s;
};
const urlOrEmpty = v => {
  const s = str(v, 300);
  if (s && !/^https?:\/\/[^\s]+$/i.test(s)) fail(400, 'Links must start with http:// or https://');
  return s;
};
const validGenres = (list, max = 8) => (Array.isArray(list) ? list : []).filter(g => GENRE_INDEX[g]).slice(0, max);
const validCity = c => (CITY_INDEX[c] ? c : fail(400, 'Pick a city from the list'));

// "0:00 Artist - Title" per line; also accepts 1:02:03 and en/em dashes.
function parseTracklist(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/).slice(0, 200)) {
    const m = /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s*[-–—.)]?\s*(.+)$/.exec(line);
    if (!m) continue;
    const start = (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3];
    const rest = m[4].trim().slice(0, 160);
    const split = rest.split(/\s+[-–—]\s+/);
    out.push(split.length > 1 ? { artist: split[0], title: split.slice(1).join(' - '), start } : { artist: '', title: rest, start });
  }
  return out.sort((a, b) => a.start - b.start);
}

/* ---------- counts & serializers ---------- */

function counts() {
  const likes = {}, comments = {}, followers = {}, following = {};
  for (const l of db.likes) likes[l.mixId] = (likes[l.mixId] || 0) + 1;
  for (const c of db.comments) comments[c.mixId] = (comments[c.mixId] || 0) + 1;
  for (const f of db.follows) { followers[f.to] = (followers[f.to] || 0) + 1; following[f.from] = (following[f.from] || 0) + 1; }
  return { likes, comments, followers, following };
}

function miniUser(u) {
  return { id: u.id, handle: u.handle, name: u.name, city: u.city, isDj: !!u.dj, avatar: u.avatar ? `/media/covers/${u.avatar}` : null };
}

function pubMix(m, c, { full = false } = {}) {
  const dj = userById(m.djId);
  return {
    id: m.id, title: m.title, genre: m.genre, bpm: m.bpm || null, duration: m.duration, status: m.status,
    tracks: m.tracks, description: full ? m.description : undefined,
    audioUrl: m.audio ? `/media/audio/${m.audio}` : null, coverUrl: m.cover ? `/media/covers/${m.cover}` : null,
    plays: m.plays, likes: (m.baseLikes || 0) + (c.likes[m.id] || 0), comments: c.comments[m.id] || 0,
    createdAt: m.createdAt, dj: dj ? miniUser(dj) : null,
  };
}

function followerCount(u, c) { return (u.dj?.baseFollowers || 0) + (c.followers[u.id] || 0); }
const isFollowing = (me, u) => !!me && db.follows.some(f => f.from === me.id && f.to === u.id);
const followingSet = me => new Set(me ? db.follows.filter(f => f.from === me.id).map(f => f.to) : []);
const likedSet = me => new Set(me ? db.likes.filter(l => l.userId === me.id).map(l => l.mixId) : []);

function pubDj(u, c, me) {
  return { ...miniUser(u), genres: u.dj.genres, bookable: u.dj.bookable, followers: followerCount(u, c), following: isFollowing(me, u), bio: u.dj.bio };
}

function meFull(u) {
  return {
    ...miniUser(u), email: u.email, genres: u.genres, onboarded: !!u.onboarded,
    dj: u.dj ? { bio: u.dj.bio, genres: u.dj.genres, links: u.dj.links, bookable: u.dj.bookable } : null,
    following: [...followingSet(u)], liked: [...likedSet(u)], going: db.rsvps.filter(x => x.userId === u.id).map(x => x.eventId), privateGoing: !!u.privateGoing, demo: !!u.demo,
  };
}

// What someone is listening to. Demo listeners get a simulated "now playing" that changes every 12 minutes.
function presenceOf(u) {
  const p = db.presence[u.id];
  if (p && p.mixId && now() - p.at < 10 * 60e3) return { mixId: p.mixId, at: p.at, live: true };
  if (u.demo && !u.dj && !u.demoLogin) {
    const slot = Math.floor(now() / (12 * 60e3));
    const r = rng(u.id + ':' + slot);
    if (r() < 0.6) {
      const pool = liveMixes().filter(m => u.genres.includes(m.genre));
      if (pool.length) return { mixId: pick(r, pool).id, at: now() - Math.floor(r() * 8 * 60e3), live: true };
    }
  }
  const last = db.plays.findLast(x => x.userId === u.id);
  return last ? { mixId: last.mixId, at: last.at, live: false } : null;
}

function djsNear(cityId, c, me, limit = 12) {
  const here = CITY_INDEX[cityId];
  return db.users.filter(u => u.dj && u.id !== me?.id)
    .map(u => ({ ...pubDj(u, c, me), km: Math.round(distanceKm(here, CITY_INDEX[u.city])) }))
    .sort((a, b) => a.km - b.km || b.followers - a.followers)
    .slice(0, limit);
}

const trending = c => liveMixes().map(m => ({ m, s: m.plays * Math.exp(-(now() - m.createdAt) / (30 * DAY)) }))
  .sort((a, b) => b.s - a.s).map(x => pubMix(x.m, c));
const fresh = c => liveMixes().sort((a, b) => b.createdAt - a.createdAt).map(m => pubMix(m, c));

/* ---------- events ---------- */

function friendIdsOf(me) {
  const following = followingSet(me);
  return new Set(db.users.filter(u => following.has(u.id) && !u.dj).map(u => u.id));
}

// Shared context so serializing many events doesn't recount everything per event.
function eventCtx(me, cityId) {
  const counts = {};
  for (const x of db.rsvps) counts[x.eventId] = (counts[x.eventId] || 0) + 1;
  return {
    counts, friends: me ? friendIdsOf(me) : new Set(),
    mine: new Set(me ? db.rsvps.filter(x => x.userId === me.id).map(x => x.eventId) : []),
    here: CITY_INDEX[cityId] || CITY_INDEX[me?.city] || CITY_INDEX.london,
  };
}

const showsGoing = u => u && !u.privateGoing;

function pubEvent(e, x, { full = false } = {}) {
  const friendsGoing = db.rsvps.filter(r => r.eventId === e.id && x.friends.has(r.userId)).map(r => userById(r.userId)).filter(showsGoing).slice(0, 5).map(miniUser);
  const host = userById(e.hostId);
  return {
    id: e.id, title: e.title, date: e.date, time: e.time, venue: e.venue, city: e.city, lat: e.lat, lng: e.lng, genre: e.genre,
    price: e.price, link: e.link, description: full ? e.description : undefined,
    host: host ? miniUser(host) : null, lineup: e.lineup.map(userById).filter(Boolean).map(miniUser),
    going: (e.baseGoing || 0) + (x.counts[e.id] || 0), friendsGoing, rsvp: x.mine.has(e.id),
    km: Math.round(distanceKm(x.here, e)),
  };
}

const byDateTime = (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);

function dateRange(when) {
  const t = todayStr();
  if (when === 'week') return [t, addDays(t, 7)];
  if (when === 'month') return [t, addDays(t, 30)];
  if (when === 'weekend') {
    const dow = new Date(t + 'T12:00:00Z').getUTCDay(); // 0 Sun … 6 Sat
    if (dow === 0) return [t, t];
    if (dow === 6) return [t, addDays(t, 1)];
    return [addDays(t, 5 - dow), addDays(t, 7 - dow)];
  }
  return [t, addDays(t, 90)];
}

function eventInput(b) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) fail(400, 'Pick a date');
  if (b.date < todayStr()) fail(400, 'Pick a date in the future');
  if (!/^\d{2}:\d{2}$/.test(b.time || '')) fail(400, 'Pick a start time');
  return {
    title: str(b.title, 80, 1), date: b.date, time: b.time, venue: str(b.venue, 80, 1), city: validCity(b.city),
    genre: GENRE_INDEX[b.genre] ? b.genre : fail(400, 'Pick a genre'), price: str(b.price, 30), link: urlOrEmpty(b.link), description: str(b.description, 1000),
  };
}
function ownEvent(me, id) {
  const e = db.events.find(x => x.id === id) || fail(404, 'Event not found');
  if (e.hostId !== requireDj(me).id) fail(403, 'Not your event');
  return e;
}

/* ---------- friends activity ---------- */

function friendActivity(me, c) {
  return db.users.filter(u => friendIdsOf(me).has(u.id)).map(u => ({ user: miniUser(u), p: presenceOf(u) })).filter(x => x.p)
    .sort((a, b) => b.p.live - a.p.live || b.p.at - a.p.at).slice(0, 30)
    .map(({ user, p }) => ({ user, live: p.live, at: p.at, mix: mixById(p.mixId) && pubMix(mixById(p.mixId), c) }))
    .filter(x => x.mix);
}

/* ---------- personalised home ---------- */

// Deliberately short: picks, new from follows, and a small preview of what's on nearby.
function homeFor(me) {
  const c = counts();
  const following = followingSet(me);
  const liked = likedSet(me);
  const friendIds = friendIdsOf(me);
  const myPlays = db.plays.filter(p => p.userId === me.id);
  const played = new Set(myPlays.map(p => p.mixId));

  const gw = {};
  for (const g of me.genres) gw[g] = (gw[g] || 0) + 3;
  for (const id of liked) { const m = mixById(id); if (m) gw[m.genre] = (gw[m.genre] || 0) + 1; }
  for (const p of myPlays) { const m = mixById(p.mixId); if (m) gw[m.genre] = (gw[m.genre] || 0) + 0.3; }
  const friendLikes = {};
  for (const l of db.likes) if (friendIds.has(l.userId)) friendLikes[l.mixId] = (friendLikes[l.mixId] || 0) + 1;

  const score = m => (gw[m.genre] || 0) + (following.has(m.djId) ? 3 : 0) + (friendLikes[m.id] || 0) * 1.5
    + Math.log10(1 + m.plays) * 0.6 + 3 * Math.exp(-(now() - m.createdAt) / (14 * DAY))
    - (played.has(m.id) ? 2.5 : 0) - (liked.has(m.id) ? 1 : 0) + (m.djId === me.id ? -10 : 0);
  const live = liveMixes();

  const x = eventCtx(me);
  const [from, to] = dateRange('month');
  const soon = db.events.filter(e => e.date >= from && e.date <= to).map(e => pubEvent(e, x));
  const near = soon.filter(e => e.km < 150).sort(byDateTime);

  return {
    city: me.city,
    picked: live.map(m => ({ m, s: score(m) })).sort((a, b) => b.s - a.s).slice(0, 12).map(v => pubMix(v.m, c)),
    following: live.filter(m => following.has(m.djId)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 12).map(m => pubMix(m, c)),
    events: (near.length ? near : soon.sort((a, b) => a.km - b.km)).slice(0, 3),
    plans: db.rsvps.filter(r => r.userId === me.id).map(r => db.events.find(e => e.id === r.eventId)).filter(e => e && e.date >= todayStr()).sort(byDateTime).slice(0, 3).map(e => pubEvent(e, x)),
  };
}

/* ---------- http plumbing ---------- */

function send(res, status, body, headers = {}) {
  const data = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(data);
}

function readJson(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', ch => { size += ch.length; if (size > limit) { reject(new HttpError(413, 'Request too large')); req.destroy(); } else chunks.push(ch); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new HttpError(400, 'Invalid JSON')); } });
    req.on('error', reject);
  });
}

function writeUpload(req, file, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) return reject(new HttpError(413, 'File is too large'));
    const tmp = file + '.part';
    const out = fs.createWriteStream(tmp);
    let size = 0, failed = false;
    const abort = err => { if (failed) return; failed = true; out.destroy(); fs.rm(tmp, { force: true }, () => {}); reject(err); };
    req.on('data', ch => { size += ch.length; if (size > limit) { abort(new HttpError(413, 'File is too large')); req.destroy(); } });
    req.on('error', abort);
    out.on('error', abort);
    out.on('finish', () => { if (failed) return; if (!size) return abort(new HttpError(400, 'Empty file')); fs.renameSync(tmp, file); resolve(size); });
    req.pipe(out);
  });
}

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function sessionUser(req) {
  const tok = parseCookies(req).cu_session;
  const s = tok && db.sessions[tok];
  return s ? userById(s.userId) : null;
}
function startSession(res, u) {
  const tok = crypto.randomBytes(32).toString('base64url');
  db.sessions[tok] = { userId: u.id, at: now() };
  save();
  res.setHeader('Set-Cookie', `cu_session=${tok}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`);
}

const requireUser = me => me || fail(401, 'Sign in to do that');
const requireDj = me => (requireUser(me).dj ? me : fail(403, 'Only DJ accounts can do that'));
function ownMix(me, id) {
  const m = mixById(id) || fail(404, 'Mix not found');
  if (m.djId !== requireDj(me).id) fail(403, 'Not your mix');
  return m;
}
function removeFile(dir, name) { if (name) fs.rm(path.join(dir, name), { force: true }, () => {}); }

/* ---------- routes ---------- */

const routes = [];
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler });

route('GET', '/api/me', ({ me }) => ({ user: me ? meFull(me) : null, demo: DEMO }));

route('POST', '/api/signup', async ({ req, res }) => {
  const b = await readJson(req);
  const name = str(b.name, 40, 1);
  const email = str(b.email, 120, 3).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email');
  if (typeof b.password !== 'string' || b.password.length < 8) fail(400, 'Password must be at least 8 characters');
  if (db.users.some(u => u.email === email)) fail(409, 'An account with that email already exists');
  const u = {
    id: newId(), handle: uniqueHandle(name), name, email, ...hashPassword(b.password), city: validCity(b.city),
    genres: [], onboarded: false, createdAt: now(),
    dj: b.isDj ? { bio: '', genres: [], bookable: false, links: { booking: '', instagram: '', soundcloud: '', website: '' } } : null,
  };
  db.users.push(u);
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/login', async ({ req, res }) => {
  const b = await readJson(req);
  const u = db.users.find(x => x.email === String(b.email || '').trim().toLowerCase());
  if (!u || u.demo || !checkPassword(u, String(b.password || ''))) fail(401, 'Email or password is incorrect');
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/demo-login', async ({ req, res }) => {
  if (!DEMO) fail(404, 'Demo mode is off');
  const b = await readJson(req);
  const u = db.users.find(x => x.demoLogin === (b.as === 'dj' ? 'dj' : 'listener'));
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/logout', ({ req, res }) => {
  const tok = parseCookies(req).cu_session;
  if (tok) { delete db.sessions[tok]; save(); }
  res.setHeader('Set-Cookie', 'cu_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  return { ok: true };
});

route('PATCH', '/api/me', async ({ req, me }) => {
  requireUser(me);
  const b = await readJson(req);
  if ('name' in b) me.name = str(b.name, 40, 1);
  if ('city' in b) me.city = validCity(b.city);
  if ('genres' in b) {
    me.genres = validGenres(b.genres);
    if (me.dj && !me.dj.genres.length) me.dj.genres = me.genres.slice(0, 4);
  }
  if ('onboarded' in b) me.onboarded = !!b.onboarded;
  if ('privateGoing' in b) me.privateGoing = !!b.privateGoing;
  if (b.becomeDj && !me.dj) me.dj = { bio: '', genres: me.genres.slice(0, 3), bookable: false, links: { booking: '', instagram: '', soundcloud: '', website: '' } };
  if (b.dj && me.dj) {
    const d = b.dj;
    if ('bio' in d) me.dj.bio = str(d.bio, 600);
    if ('genres' in d) me.dj.genres = validGenres(d.genres, 4);
    if ('bookable' in d) me.dj.bookable = !!d.bookable;
    if (d.links) {
      const booking = str(d.links.booking, 120);
      if (booking && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking) && !/^https?:\/\//.test(booking)) fail(400, 'Booking contact must be an email or a link');
      me.dj.links = { booking, instagram: urlOrEmpty(d.links.instagram), soundcloud: urlOrEmpty(d.links.soundcloud), website: urlOrEmpty(d.links.website) };
    }
  }
  save();
  return { user: meFull(me) };
});

route('GET', '/api/home', ({ me }) => homeFor(requireUser(me)));

route('GET', '/api/explore', ({ me }) => {
  const c = counts();
  const djs = db.users.filter(u => u.dj).map(u => pubDj(u, c, me)).sort((a, b) => b.followers - a.followers);
  return {
    trending: trending(c).slice(0, 16), fresh: fresh(c).slice(0, 16), djs,
    genres: GENRES.map(g => ({ id: g.id, count: liveMixes().filter(m => m.genre === g.id).length })),
    city: me?.city || null,
    local: me ? liveMixes().filter(m => { const d = userById(m.djId); return d && distanceKm(CITY_INDEX[me.city], CITY_INDEX[d.city]) < 300; }).sort((a, b) => b.plays - a.plays).slice(0, 16).map(m => pubMix(m, c)) : [],
    djsNear: me ? djsNear(me.city, c, me, 16) : [],
    upcoming: db.events.filter(e => e.date >= todayStr()).length,
  };
});

route('GET', '/api/genre/:id', ({ params, me }) => {
  const g = GENRE_INDEX[params.id] || fail(404, 'Genre not found');
  const c = counts();
  return {
    genre: g.id,
    mixes: liveMixes().filter(m => m.genre === g.id).map(m => pubMix(m, c)),
    djs: db.users.filter(u => u.dj && u.dj.genres.includes(g.id)).map(u => pubDj(u, c, me)).sort((a, b) => b.followers - a.followers),
  };
});

route('GET', '/api/events', ({ url, me }) => {
  const city = CITY_INDEX[url.searchParams.get('city')] ? url.searchParams.get('city') : me?.city || 'london';
  const genre = GENRE_INDEX[url.searchParams.get('genre')] ? url.searchParams.get('genre') : null;
  const [from, to] = dateRange(url.searchParams.get('when'));
  const x = eventCtx(me, city);
  const events = db.events.filter(e => e.date >= from && e.date <= to && (!genre || e.genre === genre)).map(e => pubEvent(e, x)).sort(byDateTime);
  return { city, from, to, events };
});

route('GET', '/api/events/:id', ({ params, me }) => {
  const e = db.events.find(x => x.id === params.id) || fail(404, 'Event not found');
  const x = eventCtx(me, e.city);
  const c = counts();
  return {
    event: pubEvent(e, x, { full: true }),
    lineup: e.lineup.map(userById).filter(u => u?.dj).map(u => pubDj(u, c, me)),
    goingSample: db.rsvps.filter(r => r.eventId === e.id).map(r => userById(r.userId)).filter(showsGoing).slice(-8).map(miniUser),
    more: db.events.filter(o => o.id !== e.id && o.date >= todayStr() && distanceKm(e, o) < 150).map(o => pubEvent(o, x)).sort(byDateTime).slice(0, 4),
    own: me?.id === e.hostId,
  };
});

route('POST', '/api/events', async ({ req, me }) => {
  requireDj(me);
  const input = eventInput(await readJson(req));
  const id = newId();
  const e = { id, hostId: me.id, lineup: [me.id], ...input, ...venueCoords(input.city, id + input.venue), baseGoing: 0, createdAt: now() };
  db.events.push(e);
  save();
  return { event: pubEvent(e, eventCtx(me)) };
});

route('PATCH', '/api/events/:id', async ({ req, params, me }) => {
  const e = ownEvent(me, params.id);
  const input = eventInput(await readJson(req));
  const moved = input.city !== e.city || input.venue !== e.venue;
  Object.assign(e, input, moved ? venueCoords(input.city, e.id + input.venue) : {});
  save();
  return { event: pubEvent(e, eventCtx(me)) };
});

route('DELETE', '/api/events/:id', ({ params, me }) => {
  const e = ownEvent(me, params.id);
  db.events = db.events.filter(x => x !== e);
  db.rsvps = db.rsvps.filter(r => r.eventId !== e.id);
  save();
  return { ok: true };
});

route('POST', '/api/events/:id/rsvp', ({ params, me }) => {
  requireUser(me);
  const e = db.events.find(x => x.id === params.id) || fail(404, 'Event not found');
  if (!db.rsvps.some(r => r.userId === me.id && r.eventId === e.id)) db.rsvps.push({ userId: me.id, eventId: e.id, at: now() });
  save();
  return { rsvp: true, going: pubEvent(e, eventCtx(me)).going };
});
route('DELETE', '/api/events/:id/rsvp', ({ params, me }) => {
  requireUser(me);
  const e = db.events.find(x => x.id === params.id) || fail(404, 'Event not found');
  db.rsvps = db.rsvps.filter(r => !(r.userId === me.id && r.eventId === e.id));
  save();
  return { rsvp: false, going: pubEvent(e, eventCtx(me)).going };
});

route('GET', '/api/friends', ({ me }) => {
  requireUser(me);
  const c = counts();
  const friendIds = friendIdsOf(me);
  const following = followingSet(me);
  const friendLikes = {};
  for (const l of db.likes) if (friendIds.has(l.userId)) (friendLikes[l.mixId] ||= []).push(l.userId);
  const x = eventCtx(me);
  const t = todayStr();
  return {
    count: friendIds.size,
    listening: friendActivity(me, c),
    goingOut: db.events.filter(e => e.date >= t && db.rsvps.some(r => r.eventId === e.id && friendIds.has(r.userId) && showsGoing(userById(r.userId)))).map(e => pubEvent(e, x)).sort(byDateTime).slice(0, 12),
    hearting: Object.entries(friendLikes).sort((a, b) => b[1].length - a[1].length).slice(0, 14)
      .map(([id]) => mixById(id)).filter(m => m && isLive(m))
      .map(m => ({ ...pubMix(m, c), friends: friendLikes[m.id].slice(0, 3).map(id => miniUser(userById(id))) })),
    suggestions: db.users.filter(u => !u.dj && u.id !== me.id && !following.has(u.id))
      .map(u => ({ u, s: (u.city === me.city ? 3 : 0) + u.genres.filter(g => me.genres.includes(g)).length }))
      .sort((a, b) => b.s - a.s).slice(0, 8).map(v => miniUser(v.u)),
  };
});

route('GET', '/api/mixes/:id', ({ params, me }) => {
  const m = mixById(params.id);
  if (!m || (!isLive(m) && m.djId !== me?.id)) fail(404, 'Mix not found');
  const c = counts();
  const dj = userById(m.djId);
  return {
    mix: pubMix(m, c, { full: true }),
    dj: dj ? pubDj(dj, c, me) : null,
    liked: !!me && db.likes.some(l => l.userId === me.id && l.mixId === m.id),
    comments: db.comments.filter(x => x.mixId === m.id).sort((a, b) => b.at - a.at).map(x => ({ ...x, user: miniUser(userById(x.userId) || { id: '', handle: '', name: 'Deleted user', city: '' }) })),
    more: liveMixes().filter(x => x.djId === m.djId && x.id !== m.id).sort((a, b) => b.createdAt - a.createdAt).map(x => pubMix(x, c)),
    related: liveMixes().filter(x => x.genre === m.genre && x.djId !== m.djId).sort((a, b) => b.plays - a.plays).slice(0, 12).map(x => pubMix(x, c)),
  };
});

route('POST', '/api/mixes', async ({ req, me }) => {
  requireDj(me);
  const b = await readJson(req);
  const duration = Number(b.duration);
  if (!(duration > 0 && duration < 24 * 3600)) fail(400, 'Could not read the audio length');
  const m = {
    id: newId(), djId: me.id, title: str(b.title, 90, 1), genre: GENRE_INDEX[b.genre] ? b.genre : fail(400, 'Pick a genre'),
    description: str(b.description, 1500), tracks: parseTracklist(b.tracklist).filter(t => t.start < duration),
    duration, bpm: null, status: 'draft', audio: null, cover: null, createdAt: now(), plays: 0,
  };
  db.mixes.push(m);
  save();
  return { mix: pubMix(m, counts(), { full: true }) };
});

route('PUT', '/api/mixes/:id/audio', async ({ req, params, me }) => {
  const m = ownMix(me, params.id);
  const type = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
  const ext = AUDIO_EXT[type] || fail(415, 'Upload an MP3, M4A, WAV, FLAC or OGG file');
  const name = `${m.id}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  await writeUpload(req, path.join(AUDIO_DIR, name), MAX_AUDIO);
  removeFile(AUDIO_DIR, m.audio);
  m.audio = name;
  if (m.status === 'draft') { m.status = 'live'; m.createdAt = now(); }
  save();
  return { mix: pubMix(m, counts(), { full: true }) };
});

route('PUT', '/api/mixes/:id/cover', async ({ req, params, me }) => {
  const m = ownMix(me, params.id);
  const type = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
  const ext = COVER_EXT[type] || fail(415, 'Cover must be a JPG, PNG or WebP image');
  const name = `${m.id}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  await writeUpload(req, path.join(COVER_DIR, name), MAX_COVER);
  removeFile(COVER_DIR, m.cover);
  m.cover = name;
  save();
  return { mix: pubMix(m, counts(), { full: true }) };
});

route('PATCH', '/api/mixes/:id', async ({ req, params, me }) => {
  const m = ownMix(me, params.id);
  const b = await readJson(req);
  if ('title' in b) m.title = str(b.title, 90, 1);
  if ('genre' in b) m.genre = GENRE_INDEX[b.genre] ? b.genre : fail(400, 'Pick a genre');
  if ('description' in b) m.description = str(b.description, 1500);
  if ('tracklist' in b) m.tracks = parseTracklist(b.tracklist).filter(t => t.start < m.duration);
  save();
  return { mix: pubMix(m, counts(), { full: true }) };
});

route('DELETE', '/api/mixes/:id', ({ params, me }) => {
  const m = ownMix(me, params.id);
  db.mixes = db.mixes.filter(x => x !== m);
  db.likes = db.likes.filter(l => l.mixId !== m.id);
  db.comments = db.comments.filter(x => x.mixId !== m.id);
  removeFile(AUDIO_DIR, m.audio);
  removeFile(COVER_DIR, m.cover);
  save();
  return { ok: true };
});

route('POST', '/api/mixes/:id/like', ({ params, me }) => {
  requireUser(me);
  const m = mixById(params.id);
  if (!m || !isLive(m)) fail(404, 'Mix not found');
  if (!db.likes.some(l => l.userId === me.id && l.mixId === m.id)) db.likes.push({ userId: me.id, mixId: m.id, at: now() });
  save();
  return { liked: true, likes: (m.baseLikes || 0) + counts().likes[m.id] };
});
route('DELETE', '/api/mixes/:id/like', ({ params, me }) => {
  requireUser(me);
  const m = mixById(params.id) || fail(404, 'Mix not found');
  db.likes = db.likes.filter(l => !(l.userId === me.id && l.mixId === m.id));
  save();
  return { liked: false, likes: (m.baseLikes || 0) + (counts().likes[m.id] || 0) };
});

route('POST', '/api/mixes/:id/comments', async ({ req, params, me }) => {
  requireUser(me);
  const m = mixById(params.id);
  if (!m || !isLive(m)) fail(404, 'Mix not found');
  const b = await readJson(req);
  const t = b.t == null ? null : Math.max(0, Math.min(m.duration, Math.floor(Number(b.t) || 0)));
  const cmt = { id: newId(), mixId: m.id, userId: me.id, text: str(b.text, 500, 1), t, at: now() };
  db.comments.push(cmt);
  save();
  return { comment: { ...cmt, user: miniUser(me) } };
});

route('DELETE', '/api/comments/:id', ({ params, me }) => {
  requireUser(me);
  const cmt = db.comments.find(x => x.id === params.id) || fail(404, 'Comment not found');
  if (cmt.userId !== me.id && mixById(cmt.mixId)?.djId !== me.id) fail(403, 'You can only delete your own comments');
  db.comments = db.comments.filter(x => x !== cmt);
  save();
  return { ok: true };
});

route('POST', '/api/mixes/:id/play', ({ params, me }) => {
  const m = mixById(params.id);
  if (!m || !isLive(m)) fail(404, 'Mix not found');
  m.plays++;
  if (me) {
    db.plays.push({ userId: me.id, mixId: m.id, at: now() });
    if (db.plays.length > 20000) db.plays = db.plays.slice(-15000);
    db.presence[me.id] = { mixId: m.id, at: now() };
  }
  save();
  return { plays: m.plays };
});

route('POST', '/api/presence', async ({ req, me }) => {
  if (!me) return { ok: true };
  const b = await readJson(req);
  db.presence[me.id] = { mixId: b.mixId && mixById(b.mixId) ? b.mixId : null, at: now() };
  return { ok: true };
});

route('GET', '/api/users/:handle', ({ params, me }) => {
  const u = userByHandle(params.handle) || fail(404, 'Profile not found');
  const c = counts();
  const own = me?.id === u.id;
  const seen = new Set();
  const recent = db.plays.filter(p => p.userId === u.id).reverse().filter(p => !seen.has(p.mixId) && seen.add(p.mixId)).slice(0, 12)
    .map(p => mixById(p.mixId)).filter(m => m && isLive(m)).map(m => pubMix(m, c));
  const hearted = db.likes.filter(l => l.userId === u.id).sort((a, b) => b.at - a.at).slice(0, 18)
    .map(l => mixById(l.mixId)).filter(m => m && isLive(m)).map(m => pubMix(m, c));
  const followingUsers = db.follows.filter(f => f.from === u.id).map(f => userById(f.to)).filter(Boolean);
  const p = presenceOf(u);
  return {
    user: {
      ...miniUser(u), genres: u.genres, followers: followerCount(u, c), followingCount: c.following[u.id] || 0,
      isFollowing: isFollowing(me, u), followsYou: !!me && db.follows.some(f => f.from === u.id && f.to === me.id), own,
      dj: u.dj ? { bio: u.dj.bio, genres: u.dj.genres, links: u.dj.links, bookable: u.dj.bookable } : null,
    },
    listening: p && p.live && mixById(p.mixId) ? pubMix(mixById(p.mixId), c) : null,
    mixes: u.dj ? db.mixes.filter(m => m.djId === u.id && (isLive(m) || own)).sort((a, b) => b.createdAt - a.createdAt).map(m => pubMix(m, c)) : [],
    recent, hearted,
    followingDjs: followingUsers.filter(x => x.dj).slice(0, 20).map(x => pubDj(x, c, me)),
    friends: followingUsers.filter(x => !x.dj).slice(0, 20).map(miniUser),
    events: db.events.filter(e => e.date >= todayStr() && e.lineup.includes(u.id)).sort(byDateTime).map(e => pubEvent(e, eventCtx(me))),
    goingTo: (u.privateGoing && !own ? [] : db.rsvps.filter(r => r.userId === u.id)).map(r => db.events.find(e => e.id === r.eventId)).filter(e => e && e.date >= todayStr()).sort(byDateTime).slice(0, 8).map(e => pubEvent(e, eventCtx(me))),
  };
});

route('POST', '/api/users/:handle/follow', ({ params, me }) => {
  requireUser(me);
  const u = userByHandle(params.handle) || fail(404, 'Profile not found');
  if (u.id === me.id) fail(400, 'You can’t follow yourself');
  if (!isFollowing(me, u)) db.follows.push({ from: me.id, to: u.id, at: now() });
  save();
  return { following: true, followers: followerCount(u, counts()) };
});
route('DELETE', '/api/users/:handle/follow', ({ params, me }) => {
  requireUser(me);
  const u = userByHandle(params.handle) || fail(404, 'Profile not found');
  db.follows = db.follows.filter(f => !(f.from === me.id && f.to === u.id));
  save();
  return { following: false, followers: followerCount(u, counts()) };
});

route('GET', '/api/search', ({ url, me }) => {
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  if (!q) return { mixes: [], djs: [], people: [], tracks: [] };
  const c = counts();
  const has = s => String(s || '').toLowerCase().includes(q);
  const live = liveMixes();
  const tracks = [];
  for (const m of live) for (const t of m.tracks) if (tracks.length < 30 && (has(t.title) || has(t.artist))) tracks.push({ ...t, mix: pubMix(m, c) });
  return {
    mixes: live.filter(m => has(m.title) || has(userById(m.djId)?.name) || has(GENRE_INDEX[m.genre]?.name)).sort((a, b) => b.plays - a.plays).slice(0, 30).map(m => pubMix(m, c)),
    djs: db.users.filter(u => u.dj && (has(u.name) || has(CITY_INDEX[u.city]?.name) || u.dj.genres.some(g => has(GENRE_INDEX[g].name)))).map(u => pubDj(u, c, me)),
    people: db.users.filter(u => !u.dj && u.id !== me?.id && (has(u.name) || has(u.handle))).slice(0, 20).map(miniUser),
    tracks,
  };
});

route('GET', '/api/library', ({ me }) => {
  requireUser(me);
  const c = counts();
  const seen = new Set();
  return {
    hearted: db.likes.filter(l => l.userId === me.id).sort((a, b) => b.at - a.at).map(l => mixById(l.mixId)).filter(m => m && isLive(m)).map(m => pubMix(m, c)),
    following: db.follows.filter(f => f.from === me.id).map(f => userById(f.to)).filter(Boolean).map(u => (u.dj ? pubDj(u, c, me) : { ...miniUser(u), following: true })),
    history: db.plays.filter(p => p.userId === me.id).reverse().filter(p => !seen.has(p.mixId) && seen.add(p.mixId)).slice(0, 50)
      .map(p => mixById(p.mixId)).filter(m => m && isLive(m)).map(m => pubMix(m, c)),
  };
});

route('GET', '/api/suggestions', ({ me }) => {
  requireUser(me);
  const c = counts();
  const here = CITY_INDEX[me.city];
  const djs = db.users.filter(u => u.dj && u.id !== me.id)
    .map(u => ({ u, s: u.dj.genres.filter(g => me.genres.includes(g)).length * 2 + (distanceKm(here, CITY_INDEX[u.city]) < 300 ? 3 : 0) + Math.log10(followerCount(u, c)) }))
    .sort((a, b) => b.s - a.s).slice(0, 12).map(x => ({ ...pubDj(x.u, c, me), km: Math.round(distanceKm(here, CITY_INDEX[x.u.city])) }));
  const people = db.users.filter(u => !u.dj && u.id !== me.id)
    .map(u => ({ u, s: (u.city === me.city ? 3 : 0) + u.genres.filter(g => me.genres.includes(g)).length }))
    .sort((a, b) => b.s - a.s).slice(0, 8).map(x => ({ ...miniUser(x.u), following: isFollowing(me, x.u) }));
  return { djs, people };
});

route('GET', '/api/studio', ({ me }) => {
  requireDj(me);
  const c = counts();
  const mine = db.mixes.filter(m => m.djId === me.id).sort((a, b) => b.createdAt - a.createdAt);
  const mixes = mine.map(m => pubMix(m, c, { full: true }));
  return {
    stats: {
      plays: mine.reduce((s, m) => s + m.plays, 0), likes: mixes.reduce((s, m) => s + m.likes, 0),
      followers: followerCount(me, c), comments: mixes.reduce((s, m) => s + m.comments, 0),
    },
    mixes,
    events: db.events.filter(e => e.hostId === me.id).sort(byDateTime).map(e => ({ ...pubEvent(e, eventCtx(me)), past: e.date < todayStr() })),
    recentComments: db.comments.filter(x => mine.some(m => m.id === x.mixId)).sort((a, b) => b.at - a.at).slice(0, 8)
      .map(x => ({ ...x, user: miniUser(userById(x.userId) || { id: '', handle: '', name: 'Deleted user', city: '' }), mixTitle: mixById(x.mixId).title })),
  };
});

/* ---------- charts: top DJs per genre ----------
   Rolling 7-day score from activity on the DJ's mixes in that genre, plus a smaller, decaying
   boost from how popular those mixes are overall. Movement compares against the week before. */

const WEEK = 7 * DAY;

function chartScores(genre, end) {
  const start = end - WEEK;
  const inWindow = at => at > start && at <= end;
  const scores = [];
  for (const d of db.users) {
    if (!d.dj) continue;
    const mixes = db.mixes.filter(m => m.djId === d.id && m.genre === genre && isLive(m) && m.createdAt <= end);
    if (!mixes.length) continue;
    const ids = new Set(mixes.map(m => m.id));
    const plays = db.plays.filter(p => ids.has(p.mixId) && inWindow(p.at)).length;
    const hearts = db.likes.filter(l => ids.has(l.mixId) && inWindow(l.at)).length;
    const comments = db.comments.filter(c => ids.has(c.mixId) && inWindow(c.at)).length;
    const followers = db.follows.filter(f => f.to === d.id && inWindow(f.at)).length;
    const base = mixes.reduce((s, m) => s + (m.plays / 10000) * Math.exp(-(end - m.createdAt) / (30 * DAY)), 0);
    scores.push({ d, mixes, score: base + plays * 2 + hearts * 3 + comments * 2 + followers * 4, week: { plays, hearts, followers } });
  }
  return scores.sort((a, b) => b.score - a.score);
}

function chartFor(genre, me, c = counts()) {
  const t = now();
  const current = chartScores(genre, t);
  const prevRank = new Map(chartScores(genre, t - WEEK).map((x, i) => [x.d.id, i + 1]));
  return current.slice(0, 5).map((x, i) => {
    const top = [...x.mixes].sort((a, b) => b.plays - a.plays)[0];
    const was = prevRank.get(x.d.id);
    return { rank: i + 1, move: was ? was - (i + 1) : 'new', dj: pubDj(x.d, c, me), topMix: pubMix(top, c), week: x.week };
  });
}

route('GET', '/api/charts', ({ url, me }) => {
  const c = counts();
  const g = url.searchParams.get('genre');
  if (g) return { genre: GENRE_INDEX[g] ? g : fail(404, 'Genre not found'), top: chartFor(g, me, c) };
  return { charts: Object.fromEntries(GENRES.map(x => [x.id, chartFor(x.id, me, c)])) };
});

/* ---------- live ----------
   Real lives: a DJ broadcasts from their browser (camera + mixer audio) and each viewer gets a direct
   WebRTC connection to them. This server only relays connection details, chat and hearts over
   Server-Sent Events. It suits small audiences; big streams need a media server (see README).
   Demo lives: a few seeded DJs are always "on air", playing one of their mixes from a shared start time. */

const STREAMING = Symbol('streaming');
const clients = new Map(); // clientId -> { res, userId, room }
const lives = new Map();   // liveId -> real live session
const rooms = new Map();   // liveId -> { viewers: Set<clientId>, chat: [] }
const LIVE_TITLES = ['Sunday session', 'Warm-up set', 'Late night selections', 'Live from the studio', 'Bedroom set', 'Friday pre-drinks mix', 'Vinyl only tonight', 'Taking requests'];
const DEMO_SLOT = 30 * 60e3;

const room = id => { if (!rooms.has(id)) rooms.set(id, { viewers: new Set(), chat: [] }); return rooms.get(id); };
function push(cid, msg) {
  const c = clients.get(cid);
  if (c) c.res.write(`data: ${JSON.stringify(msg)}\n\n`);
}
function pushRoom(id, msg, except) {
  const r = rooms.get(id);
  if (!r) return;
  for (const cid of r.viewers) if (cid !== except) push(cid, msg);
  const l = lives.get(id);
  if (l && l.broadcaster !== except) push(l.broadcaster, msg);
}

function demoLives() {
  const slot = Math.floor(now() / DEMO_SLOT);
  const r = rng('live:' + slot);
  const eligible = db.users.filter(u => u.dj && u.demo && !u.demoLogin && liveMixes().some(m => m.djId === u.id));
  // Always keep one of the demo listener's followed DJs on air so "Following" has someone.
  const regulars = ['lagoon-kid', 'umoya-sound', 'eko-groove', 'nightbus', 'soweto-sessions'].map(userByHandle).filter(Boolean);
  const chosen = new Set([regulars[slot % regulars.length]]);
  while (chosen.size < 5 && chosen.size < eligible.length) chosen.add(pick(r, eligible));
  return [...chosen].map(dj => {
    const mix = pick(r, liveMixes().filter(m => m.djId === dj.id));
    return {
      id: `demo-${slot}-${dj.handle}`, djId: dj.id, demo: true, mixId: mix.id, genre: mix.genre,
      title: pick(r, LIVE_TITLES), startedAt: slot * DEMO_SLOT - Math.floor(r() * 25 * 60e3),
      baseViewers: 40 + Math.floor(r() * 1400),
    };
  });
}

function allLives() { return [...lives.values(), ...demoLives()]; }
function findLive(id) { return lives.get(id) || demoLives().find(l => l.id === id) || null; }

function pubLive(l, c, me) {
  const dj = userById(l.djId);
  const drift = l.demo ? Math.round(Math.sin(now() / 60e3 + l.baseViewers) * l.baseViewers * 0.05) : 0;
  return {
    id: l.id, title: l.title, genre: l.genre, startedAt: l.startedAt, demo: !!l.demo, video: l.demo ? false : !!l.video,
    viewers: (l.baseViewers || 0) + drift + (rooms.get(l.id)?.viewers.size || 0),
    dj: dj ? pubDj(dj, c, me) : null,
    mix: l.mixId ? pubMix(mixById(l.mixId), c) : null,
  };
}

function leaveRoom(cid) {
  const c = clients.get(cid);
  if (!c?.room) return;
  const id = c.room;
  c.room = null;
  const r = rooms.get(id);
  if (!r) return;
  r.viewers.delete(cid);
  const l = lives.get(id);
  if (l) push(l.broadcaster, { type: 'viewer-left', viewer: cid });
  pushRoom(id, { type: 'viewers', liveId: id, count: pubLive(findLive(id) || l || { id }, counts()).viewers });
  if (!r.viewers.size && !lives.has(id)) rooms.delete(id);
}

function endLive(id) {
  const l = lives.get(id);
  if (!l) return;
  pushRoom(id, { type: 'ended', liveId: id }, l.broadcaster);
  lives.delete(id);
  for (const cid of rooms.get(id)?.viewers || []) { const c = clients.get(cid); if (c) c.room = null; }
  rooms.delete(id);
}

function dropClient(cid) {
  leaveRoom(cid);
  for (const l of lives.values()) if (l.broadcaster === cid) endLive(l.id);
  clients.delete(cid);
}

const validCid = cid => (typeof cid === 'string' && /^[\w-]{8,64}$/.test(cid) && clients.has(cid) ? cid : fail(400, 'Live connection lost. Refresh the page.'));

route('GET', '/api/live', ({ me }) => {
  const c = counts();
  const following = followingSet(me);
  const list = allLives().map(l => pubLive(l, c, me)).filter(l => l.dj)
    .sort((a, b) => following.has(b.dj.id) - following.has(a.dj.id) || b.viewers - a.viewers);
  return { lives: list, following: list.filter(l => following.has(l.dj.id)).map(l => l.id) };
});

route('GET', '/api/live/stream', ({ req, res, url, me }) => {
  const cid = url.searchParams.get('clientId');
  if (typeof cid !== 'string' || !/^[\w-]{8,64}$/.test(cid)) fail(400, 'Bad client id');
  if (clients.has(cid)) dropClient(cid);
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  clients.set(cid, { res, userId: me?.id || null, room: null });
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); if (clients.get(cid)?.res === res) dropClient(cid); });
  return STREAMING;
});

route('POST', '/api/live/start', async ({ req, me }) => {
  requireDj(me);
  const b = await readJson(req);
  const cid = validCid(b.clientId);
  for (const l of lives.values()) if (l.djId === me.id) endLive(l.id);
  const l = {
    id: newId(), djId: me.id, broadcaster: cid, title: str(b.title, 80) || 'Live now', genre: GENRE_INDEX[b.genre] ? b.genre : me.dj.genres[0] || 'house',
    video: !!b.video, startedAt: now(),
  };
  lives.set(l.id, l);
  room(l.id);
  const c = counts();
  const out = pubLive(l, c);
  // Tell followers who are online right now.
  const fans = new Set(db.follows.filter(f => f.to === me.id).map(f => f.from));
  for (const [id, cl] of clients) if (cl.userId && fans.has(cl.userId)) push(id, { type: 'following-live', live: out });
  return { live: out };
});

route('POST', '/api/live/:id/end', ({ params, me }) => {
  const l = lives.get(params.id) || fail(404, 'Live not found');
  if (l.djId !== requireDj(me).id) fail(403, 'Not your live');
  endLive(l.id);
  return { ok: true };
});

route('POST', '/api/live/:id/join', async ({ req, params, me }) => {
  const b = await readJson(req);
  const cid = validCid(b.clientId);
  const l = findLive(params.id) || fail(404, 'This live has ended');
  leaveRoom(cid);
  const r = room(l.id);
  r.viewers.add(cid);
  clients.get(cid).room = l.id;
  const out = pubLive(l, counts(), me);
  if (!l.demo) push(l.broadcaster, { type: 'viewer-joined', viewer: cid });
  pushRoom(l.id, { type: 'viewers', liveId: l.id, count: out.viewers }, cid);
  return { live: out, chat: r.chat.slice(-30) };
});

route('POST', '/api/live/:id/leave', async ({ req }) => {
  const b = await readJson(req);
  if (clients.has(b.clientId)) leaveRoom(b.clientId);
  return { ok: true };
});

route('POST', '/api/live/:id/chat', async ({ req, params, me }) => {
  requireUser(me);
  const b = await readJson(req);
  validCid(b.clientId);
  const l = findLive(params.id) || fail(404, 'This live has ended');
  const msg = { id: newId(), user: miniUser(me), text: str(b.text, 200, 1), at: now() };
  const r = room(l.id);
  r.chat.push(msg);
  if (r.chat.length > 60) r.chat.shift();
  pushRoom(l.id, { type: 'chat', liveId: l.id, msg });
  return { ok: true };
});

route('POST', '/api/live/:id/heart', async ({ req, params }) => {
  const b = await readJson(req);
  validCid(b.clientId);
  const l = findLive(params.id) || fail(404, 'This live has ended');
  pushRoom(l.id, { type: 'heart', liveId: l.id }, b.clientId);
  return { ok: true };
});

// Relay WebRTC offers/answers/candidates, only between a live's broadcaster and its viewers.
route('POST', '/api/live/signal', async ({ req }) => {
  const b = await readJson(req, 64 * 1024);
  const from = validCid(b.clientId);
  const to = validCid(b.to);
  const ok = [...lives.values()].some(l =>
    (l.broadcaster === from && rooms.get(l.id)?.viewers.has(to)) || (l.broadcaster === to && rooms.get(l.id)?.viewers.has(from)));
  if (!ok) fail(403, 'Not connected to this live');
  push(to, { type: 'signal', from, data: b.data });
  return { ok: true };
});

/* ---------- static files ---------- */

function sendFile(req, res, file, cache) {
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': cache };
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? +range[1] : Math.max(0, st.size - +range[2]);
    let end = range[1] && range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1;
    if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return true; }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
  }
  return true;
}

function serveStatic(req, res, pathname) {
  if (pathname.startsWith('/media/')) {
    const [, , kind, name] = pathname.split('/');
    const dir = kind === 'audio' ? AUDIO_DIR : kind === 'covers' ? COVER_DIR : null;
    if (dir && name && /^[\w.-]+$/.test(name) && sendFile(req, res, path.join(dir, name), 'public, max-age=31536000, immutable')) return;
    res.writeHead(404); return res.end('Not found');
  }
  const file = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname)));
  if (file.startsWith(PUBLIC + path.sep) && path.extname(file) && sendFile(req, res, file, 'no-cache')) return;
  if (path.extname(pathname)) { res.writeHead(404); return res.end('Not found'); }
  sendFile(req, res, path.join(PUBLIC, 'index.html'), 'no-cache'); // app routes
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (!url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, url.pathname);
  }
  try {
    // Every state-changing request must come from our own scripts (blocks cross-site form posts).
    if (req.method !== 'GET' && req.headers['x-cueup'] !== '1') fail(403, 'Forbidden');
    const r = routes.find(x => x.method === req.method && x.re.test(url.pathname));
    if (!r) fail(404, 'Not found');
    const params = url.pathname.match(r.re).groups || {};
    const out = await r.handler({ req, res, url, params, me: sessionUser(req) });
    if (out !== STREAMING) send(res, 200, out);
  } catch (err) {
    if (!(err instanceof HttpError)) console.error(err);
    if (!res.headersSent) send(res, err.status || 500, { error: err instanceof HttpError ? err.message : 'Something went wrong' });
  }
});

server.listen(PORT, () => console.log(`Cueup running at http://localhost:${PORT}`));
