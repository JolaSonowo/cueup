/* Cueup server: JSON API, audio/cover uploads, and the web app. No dependencies beyond Node itself.
   Data lives in data/db.json and data/media/. Delete the data folder to reset to the demo world. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { GENRES, GENRE_INDEX, CITY_INDEX, distanceKm, venueCoords, rng, pick } from '../public/js/shared.js';
import { seed, addPastNights, addPromoters } from './seed.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DB_FILE = path.join(DATA, 'db.json');
const AUDIO_DIR = path.join(DATA, 'media', 'audio');
const COVER_DIR = path.join(DATA, 'media', 'covers');
const PORT = Number(process.env.PORT) || 3000;
// DEMO=0 runs Cueup for real people: no fictional world, no demo sign-in buttons.
const DEMO = process.env.DEMO !== '0';
// The public address, used in emailed links. Set it to your https:// address when hosting.
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const SECURE = BASE_URL.startsWith('https://');
// Behind a host's proxy (Render, Fly, Caddy…), trust its X-Forwarded-For for rate limits.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const ADMIN_EMAILS = new Set((process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
// Comma-separated codes. When set, sign-up needs one of them (a private beta).
// The "Demo admin" button. On by default only for local demos (not https), so a public demo site can't be moderated by anyone.
const DEMO_ADMIN = DEMO && (process.env.DEMO_ADMIN ? process.env.DEMO_ADMIN === '1' : !BASE_URL.startsWith('https://'));
const INVITE_CODES = new Set((process.env.INVITE_CODES || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean));
const DAY = 86400000;
const MAX_AUDIO = 600 * 1024 * 1024;
const MAX_COVER = 8 * 1024 * 1024;
const AUDIO_EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/ogg': 'ogg', 'audio/webm': 'webm' };
const COVER_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.webm': 'audio/webm' };

/* ---------- storage ---------- */

fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(COVER_DIR, { recursive: true });
const emptyWorld = () => ({ version: 5, eventSaves: [], createdAt: Date.now(), users: [], mixes: [], likes: [], follows: [], comments: [], plays: [], events: [], rsvps: [], tokens: [], reports: [], presence: {}, sessions: {} });
let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : DEMO ? seed() : emptyWorld();

const todayStr = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

// Upgrades. If nobody has signed up yet, just rebuild the demo world from the latest seed.
const SEED_VERSION = 5;
if (DEMO && db.users.length && (db.version || 1) < SEED_VERSION && db.users.every(u => u.demo)) db = seed();
db.tokens ||= [];
db.eventSaves ||= [];
db.reports ||= [];
for (const u of db.users) if (u.demo) u.emailVerified = true;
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
// v4 added official event recordings. Give an existing demo world some past nights with their recordings.
if ((db.version || 1) < 4) {
  if (db.users.some(u => u.demoLogin)) addPastNights(db, Date.now());
  db.version = 4;
}
// v5 added promoters and saved events. Give an existing demo world some promoters and listening history.
if ((db.version || 1) < 5) {
  if (db.users.some(u => u.demoLogin)) addPromoters(db, Date.now());
  db.version = 5;
}
// Keep upcoming demo events in the future so the Events page never goes empty. Past nights stay put.
for (const e of db.events) while (e.demo && !e.past && e.date < todayStr()) e.date = addDays(e.date, 28);

let saveTimer;
function flush() {
  clearTimeout(saveTimer);
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 250); };

// A copy of the database once a day, keeping two weeks. Audio and covers aren't copied; back up data/media yourself.
const BACKUP_DIR = path.join(DATA, 'backups');
function backup() {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const file = path.join(BACKUP_DIR, `db-${new Date().toISOString().slice(0, 10)}.json`);
    if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(db));
    const old = fs.readdirSync(BACKUP_DIR).filter(f => /^db-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(0, -14);
    for (const f of old) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
  } catch (e) { console.error('Backup failed:', e.message); }
}
setTimeout(backup, 5000).unref();
setInterval(backup, 6 * 3600e3).unref();
flush();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flush(); process.exit(0); });

/* ---------- helpers ---------- */

const newId = () => crypto.randomBytes(8).toString('base64url');
const now = () => Date.now();
const userById = id => db.users.find(u => u.id === id);
const userByHandle = h => db.users.find(u => u.handle === h);
const mixById = id => db.mixes.find(m => m.id === id);
const isLive = m => m.status === 'live' && !userById(m.djId)?.disabledAt;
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
  return { id: u.id, handle: u.handle, name: u.name, city: u.city, isDj: !!u.dj, isPromoter: !!u.promoter, avatar: u.avatar ? `/media/covers/${u.avatar}` : null };
}

function pubMix(m, c, { full = false } = {}) {
  const dj = userById(m.djId);
  return {
    id: m.id, title: m.title, genre: m.genre, bpm: m.bpm || null, duration: m.duration, status: m.status,
    tracks: m.tracks, description: full ? m.description : undefined,
    audioUrl: m.audio ? `/media/audio/${m.audio}` : null, coverUrl: m.cover ? `/media/covers/${m.cover}` : null,
    plays: m.plays, likes: (m.baseLikes || 0) + (c.likes[m.id] || 0), comments: c.comments[m.id] || 0,
    createdAt: m.createdAt, dj: dj ? miniUser(dj) : null, recordedAt: recordedAt(m), peaks: m.peaks || null,
  };
}

// The event a mix is the official recording of, if any.
function recordedAt(m) {
  const e = m.eventId && db.events.find(x => x.id === m.eventId);
  return e ? { id: e.id, title: e.title, venue: e.venue, city: e.city, date: e.date } : null;
}

// Only an event's host or a DJ on its lineup can post its official recording, and only once it has happened.
function recordingEvent(me, eventId) {
  if (!eventId) return null;
  const e = db.events.find(x => x.id === eventId) || fail(400, 'That event no longer exists');
  if (e.hostId !== me.id && !e.lineup.includes(me.id)) fail(403, 'You can only post recordings of events you hosted or played');
  if (e.date > todayStr()) fail(400, 'You can post the recording once the event has happened');
  return e.id;
}

function followerCount(u, c) { return (u.dj?.baseFollowers || u.promoter?.baseFollowers || 0) + (c.followers[u.id] || 0); }
const isFollowing = (me, u) => !!me && db.follows.some(f => f.from === me.id && f.to === u.id);
const followingSet = me => new Set(me ? db.follows.filter(f => f.from === me.id).map(f => f.to) : []);
const likedSet = me => new Set(me ? db.likes.filter(l => l.userId === me.id).map(l => l.mixId) : []);

function pubDj(u, c, me) {
  return { ...miniUser(u), genres: u.dj.genres, bookable: u.dj.bookable, followers: followerCount(u, c), following: isFollowing(me, u), bio: u.dj.bio };
}

function meFull(u) {
  return {
    ...miniUser(u), email: u.email, genres: u.genres, onboarded: !!u.onboarded,
    dj: u.dj ? { bio: u.dj.bio, genres: u.dj.genres, links: u.dj.links, bookable: u.dj.bookable, lastGenre: u.dj.lastGenre || null } : null,
    promoter: u.promoter ? { bio: u.promoter.bio, links: u.promoter.links } : null,
    following: [...followingSet(u)], liked: [...likedSet(u)], going: db.rsvps.filter(x => x.userId === u.id).map(x => x.eventId),
    saved: db.eventSaves.filter(x => x.userId === u.id).map(x => x.eventId), privateGoing: !!u.privateGoing, demo: !!u.demo,
    emailVerified: !!u.emailVerified || !!u.demo, isAdmin: isAdmin(u),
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
  return db.users.filter(u => u.dj && !u.disabledAt && u.id !== me?.id)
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
    saved: new Set(me ? db.eventSaves.filter(x => x.userId === me.id).map(x => x.eventId) : []),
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
    going: (e.baseGoing || 0) + (x.counts[e.id] || 0), friendsGoing, rsvp: x.mine.has(e.id), saved: x.saved.has(e.id),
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
  if (e.hostId !== requireHost(me).id && !isAdmin(me)) fail(403, 'Not your event');
  return e;
}
// DJs and promoters can post events.
const requireHost = me => (requireUser(me).dj || me.promoter ? me : fail(403, 'Only DJ and promoter accounts can post events'));
// The DJs booked for a night, as ids. A DJ posting their own night is always on it.
function lineupInput(b, me) {
  const ids = Array.isArray(b.lineup) ? b.lineup.slice(0, 12).map(String) : null;
  const lineup = ids ? ids.map(userById).filter(u => u?.dj && !u.disabledAt).map(u => u.id) : null;
  if (lineup === null) return null;
  return me.dj && !me.promoter ? [...new Set([me.id, ...lineup])] : [...new Set(lineup)];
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
  const wentTo = new Set(db.rsvps.filter(r => r.userId === me.id).map(r => r.eventId).filter(id => db.events.find(e => e.id === id)?.date <= todayStr()));
  const [from, to] = dateRange('month');
  const soon = db.events.filter(e => e.date >= from && e.date <= to).map(e => pubEvent(e, x));
  const near = soon.filter(e => e.km < 150).sort(byDateTime);

  return {
    city: me.city,
    picked: live.map(m => ({ m, s: score(m) })).sort((a, b) => b.s - a.s).slice(0, 12).map(v => pubMix(v.m, c)),
    following: live.filter(m => following.has(m.djId)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 12).map(m => pubMix(m, c)),
    nights: live.filter(m => m.eventId && wentTo.has(m.eventId)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 12).map(m => pubMix(m, c)),
    events: (near.length ? near : soon.sort((a, b) => a.km - b.km)).slice(0, 3),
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
// Session and email tokens are stored hashed, so a leaked database can't be used to sign in.
const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('base64url');
const SESSION_DAYS = 30;
const bearerToken = req => /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')?.[1] || null;
function sessionUser(req) {
  const tok = bearerToken(req) || parseCookies(req).cu_session;
  const s = tok && db.sessions[hashToken(tok)];
  if (!s || now() - s.at > SESSION_DAYS * DAY) return null;
  if (now() - s.at > DAY) { s.at = now(); save(); } // stay signed in while in use
  const u = userById(s.userId);
  return u && !u.disabledAt ? u : null;
}
function startSession(res, u) {
  const tok = crypto.randomBytes(32).toString('base64url');
  db.sessions[hashToken(tok)] = { userId: u.id, at: now() };
  save();
  res.setHeader('Set-Cookie', `cu_session=${tok}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * SESSION_DAYS}${SECURE ? '; Secure' : ''}`);
}
function endSessionsFor(u) {
  for (const [k, s] of Object.entries(db.sessions)) if (s.userId === u.id) delete db.sessions[k];
}
// Drop expired and old-format sessions.
for (const [k, s] of Object.entries(db.sessions)) if (!s?.at || now() - s.at > SESSION_DAYS * DAY || k.length !== 43) delete db.sessions[k];

/* ---------- rate limits ---------- */

const hits = new Map();
function limit(key, max, windowMs, msg = 'Too many tries. Wait a few minutes and try again.') {
  const t = now();
  const list = (hits.get(key) || []).filter(x => t - x < windowMs);
  if (list.length >= max) fail(429, msg);
  list.push(t);
  hits.set(key, list);
}
setInterval(() => { const t = now(); for (const [k, v] of hits) if (!v.some(x => t - x < 3600e3)) hits.delete(k); }, 600e3).unref();
const clientIp = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
const HOUR = 3600e3;

/* ---------- email ---------- */

// Brevo's free plan (300 emails a day, sender verified by email) or Resend. Without either, emails print to the terminal.
async function sendMail(to, subject, text) {
  const from = process.env.MAIL_FROM || 'Cueup <no-reply@example.com>';
  const [, fromName = 'Cueup', fromEmail = from] = /^(.*?)\s*<(.+)>$/.exec(from) || [];
  try {
    let res;
    if (process.env.BREVO_API_KEY) {
      res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: fromName.replace(/"/g, ''), email: fromEmail }, to: [{ email: to }], subject, textContent: text }),
      });
    } else if (process.env.RESEND_API_KEY) {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to, subject, text }),
      });
    } else {
      console.log(`\n--- Email to ${to} ---\nSubject: ${subject}\n\n${text}\n--- end ---\n`);
      return;
    }
    if (!res.ok) console.error('Email failed', res.status, await res.text().catch(() => ''));
  } catch (err) { console.error('Email failed', err.message); }
}
const emailAdmins = (subject, text) => { for (const a of ADMIN_EMAILS) sendMail(a, subject, text); };

/* ---------- email links: verification and password reset ---------- */

function makeToken(u, kind, ttl) {
  const raw = crypto.randomBytes(32).toString('base64url');
  db.tokens = db.tokens.filter(t => !(t.userId === u.id && t.kind === kind) && t.expires > now());
  db.tokens.push({ hash: hashToken(raw), userId: u.id, kind, expires: now() + ttl });
  save();
  return raw;
}
function useToken(raw, kind) {
  const h = hashToken(raw || '');
  const t = db.tokens.find(x => x.hash === h && x.kind === kind);
  if (!t || t.expires < now()) fail(400, kind === 'verify' ? 'This link has expired. You can send a new one from the banner at the top of Cueup.' : 'This link has expired. Ask for a new one.');
  db.tokens = db.tokens.filter(x => x !== t);
  return userById(t.userId) || fail(400, 'That account no longer exists');
}
function sendVerify(u) {
  const raw = makeToken(u, 'verify', 3 * DAY);
  return sendMail(u.email, 'Confirm your email for Cueup', `Hi ${u.name},\n\nConfirm your email to start posting on Cueup:\n${BASE_URL}/verify?token=${raw}\n\nThe link works for 3 days. If you didn't sign up, ignore this email.`);
}
const requireVerified = me => (requireUser(me).emailVerified || me.demo ? me : fail(403, 'Confirm your email first. Check your inbox for the link.'));
const isAdmin = u => !!u && ((DEMO_ADMIN && u.demoLogin === 'admin') || (!!u.emailVerified && ADMIN_EMAILS.has(u.email)));
const requireAdmin = me => (isAdmin(requireUser(me)) ? me : fail(403, 'Admins only'));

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

route('GET', '/api/me', ({ me }) => ({ user: me ? meFull(me) : null, demo: DEMO, demoAdmin: DEMO_ADMIN, inviteOnly: INVITE_CODES.size > 0 }));
route('GET', '/api/health', () => ({ ok: true }));

route('POST', '/api/signup', async ({ req, res }) => {
  limit(`signup:${clientIp(req)}`, 10, HOUR);
  const b = await readJson(req);
  if (INVITE_CODES.size && !INVITE_CODES.has(String(b.invite || '').trim().toUpperCase())) fail(403, 'Cueup is invite-only for now. Check your invite code.');
  const name = str(b.name, 40, 1);
  const email = str(b.email, 120, 3).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email');
  if (typeof b.password !== 'string' || b.password.length < 8) fail(400, 'Password must be at least 8 characters');
  if (db.users.some(u => u.email === email)) fail(409, 'An account with that email already exists');
  const u = {
    id: newId(), handle: uniqueHandle(name), name, email, ...hashPassword(b.password), city: validCity(b.city),
    genres: [], onboarded: false, createdAt: now(), emailVerified: false,
    dj: b.isDj || b.role === 'dj' ? { bio: '', genres: [], bookable: false, links: { booking: '', instagram: '', soundcloud: '', website: '' } } : null,
    promoter: b.role === 'promoter' ? { bio: '', links: { instagram: '', website: '' } } : null,
  };
  db.users.push(u);
  sendVerify(u);
  // Apps pass a device name and get a token back instead of a cookie.
  if (b.device) return { user: meFull(u), token: appToken(u, b.device), expiresInDays: SESSION_DAYS };
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/login', async ({ req, res }) => {
  const b = await readJson(req);
  const email = String(b.email || '').trim().toLowerCase();
  limit(`login-ip:${clientIp(req)}`, 30, 15 * 60e3);
  limit(`login:${email}`, 10, 15 * 60e3, 'Too many tries for this account. Wait 15 minutes or reset your password.');
  const u = db.users.find(x => x.email === email);
  if (!u || u.demo || !checkPassword(u, String(b.password || ''))) fail(401, 'Email or password is incorrect');
  if (u.disabledAt) fail(403, 'This account has been suspended. Contact us if you think that’s a mistake.');
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/demo-login', async ({ req, res }) => {
  if (!DEMO) fail(404, 'Demo mode is off');
  const b = await readJson(req);
  const as = ['dj', 'promoter', 'admin'].includes(b.as) ? b.as : 'listener';
  if (as === 'admin' && !DEMO_ADMIN) fail(404, 'Demo admin is off');
  const u = db.users.find(x => x.demoLogin === as) || fail(404, 'That demo account isn’t set up');
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/logout', ({ req, res }) => {
  const tok = parseCookies(req).cu_session;
  if (tok) { delete db.sessions[hashToken(tok)]; save(); }
  res.setHeader('Set-Cookie', `cu_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${SECURE ? '; Secure' : ''}`);
  return { ok: true };
});

/* ---------- email confirmation and passwords ---------- */

route('POST', '/api/verify', async ({ req, res }) => {
  const b = await readJson(req);
  const u = useToken(b.token, 'verify');
  if (u.disabledAt) fail(403, 'This account has been suspended');
  u.emailVerified = true;
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/verify/resend', async ({ me }) => {
  requireUser(me);
  if (me.emailVerified) return { ok: true };
  limit(`verify:${me.id}`, 3, HOUR, 'We’ve sent a few already. Check your spam folder, or try again in an hour.');
  await sendVerify(me);
  return { ok: true };
});

// Always answers the same way, so it can't be used to find out who has an account.
route('POST', '/api/password/forgot', async ({ req }) => {
  const b = await readJson(req);
  const email = String(b.email || '').trim().toLowerCase();
  limit(`forgot-ip:${clientIp(req)}`, 10, HOUR);
  limit(`forgot:${email}`, 3, HOUR, 'We’ve sent a few already. Check your spam folder.');
  const u = db.users.find(x => x.email === email);
  if (u && !u.demo && !u.disabledAt) {
    const raw = makeToken(u, 'reset', HOUR);
    sendMail(u.email, 'Reset your Cueup password', `Hi ${u.name},\n\nChoose a new password here:\n${BASE_URL}/reset?token=${raw}\n\nThe link works for an hour. If you didn't ask for this, ignore this email; your password hasn't changed.`);
  }
  return { ok: true };
});

route('POST', '/api/password/reset', async ({ req, res }) => {
  const b = await readJson(req);
  if (typeof b.password !== 'string' || b.password.length < 8) fail(400, 'Password must be at least 8 characters');
  limit(`reset-ip:${clientIp(req)}`, 20, HOUR);
  const u = useToken(b.token, 'reset');
  if (u.disabledAt) fail(403, 'This account has been suspended');
  Object.assign(u, hashPassword(b.password));
  u.emailVerified = true; // they opened a link sent to that inbox
  endSessionsFor(u);
  startSession(res, u);
  return { user: meFull(u) };
});

route('POST', '/api/password/change', async ({ req, res, me }) => {
  requireUser(me);
  limit(`pwchange:${me.id}`, 10, HOUR);
  const b = await readJson(req);
  if (!checkPassword(me, String(b.current || ''))) fail(400, 'Your current password isn’t right');
  if (typeof b.password !== 'string' || b.password.length < 8) fail(400, 'New password must be at least 8 characters');
  Object.assign(me, hashPassword(b.password));
  endSessionsFor(me);
  startSession(res, me);
  return { ok: true };
});

// Deletes the account and everything it posted.
route('POST', '/api/me/delete', async ({ req, res, me }) => {
  requireUser(me);
  if (me.demo) fail(400, 'Demo accounts can’t be deleted');
  const b = await readJson(req);
  if (!checkPassword(me, String(b.password || ''))) fail(400, 'That password isn’t right');
  const mine = new Set(db.mixes.filter(m => m.djId === me.id).map(m => m.id));
  for (const m of db.mixes.filter(x => mine.has(x.id))) { removeFile(AUDIO_DIR, m.audio); removeFile(COVER_DIR, m.cover); fs.rmSync(partFile(m), { force: true }); }
  const mineEvents = new Set(db.events.filter(e => e.hostId === me.id).map(e => e.id));
  db.mixes = db.mixes.filter(m => !mine.has(m.id));
  db.likes = db.likes.filter(l => l.userId !== me.id && !mine.has(l.mixId));
  db.comments = db.comments.filter(c => c.userId !== me.id && !mine.has(c.mixId));
  db.plays = db.plays.filter(p => p.userId !== me.id && !mine.has(p.mixId));
  db.follows = db.follows.filter(f => f.from !== me.id && f.to !== me.id);
  db.events = db.events.filter(e => !mineEvents.has(e.id)).map(e => ({ ...e, lineup: e.lineup.filter(id => id !== me.id) }));
  db.rsvps = db.rsvps.filter(r => r.userId !== me.id && !mineEvents.has(r.eventId));
  for (const m of db.mixes) if (mineEvents.has(m.eventId)) m.eventId = null;
  db.tokens = db.tokens.filter(t => t.userId !== me.id);
  db.reports = db.reports.filter(r => r.reporterId !== me.id);
  delete db.presence[me.id];
  endSessionsFor(me);
  db.users = db.users.filter(u => u !== me);
  save();
  res.setHeader('Set-Cookie', `cu_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${SECURE ? '; Secure' : ''}`);
  return { ok: true };
});

/* ---------- reports, takedowns and moderation ---------- */

const REPORT_REASONS = { spam: 'Spam', abuse: 'Harassment or hate', sexual: 'Sexual or violent content', impersonation: 'Pretending to be someone else', copyright: 'Copyright', other: 'Something else' };
const reportTarget = (kind, id) => (
  kind === 'mix' ? mixById(id) : kind === 'comment' ? db.comments.find(c => c.id === id) : kind === 'event' ? db.events.find(e => e.id === id) : kind === 'user' ? userById(id) : null
);

route('POST', '/api/reports', async ({ req, me }) => {
  requireUser(me);
  limit(`report:${me.id}`, 20, HOUR);
  const b = await readJson(req);
  if (!['mix', 'comment', 'user', 'event'].includes(b.kind)) fail(400, 'Choose what you’re reporting');
  const target = reportTarget(b.kind, String(b.id || '')) || fail(404, 'That’s no longer on Cueup');
  if (!REPORT_REASONS[b.reason]) fail(400, 'Choose a reason');
  if (db.reports.some(r => r.status === 'open' && r.reporterId === me.id && r.kind === b.kind && r.targetId === target.id)) return { ok: true };
  db.reports.push({ id: newId(), kind: b.kind, targetId: target.id, reason: b.reason, details: str(b.details || '', 1000), reporterId: me.id, at: now(), status: 'open' });
  save();
  emailAdmins('New report on Cueup', `${me.name} reported a ${b.kind} for: ${REPORT_REASONS[b.reason]}.\n\nReview it: ${BASE_URL}/admin`);
  return { ok: true };
});

// The copyright takedown form. Open to anyone, since rights holders usually don't have accounts.
route('POST', '/api/copyright', async ({ req, me }) => {
  limit(`copyright:${clientIp(req)}`, 5, HOUR);
  const b = await readJson(req);
  const claimant = {
    name: str(b.name, 100, 2), email: str(b.email, 160, 5).toLowerCase(), organisation: str(b.organisation || '', 120),
    work: str(b.work, 1000, 5), signature: str(b.signature, 100, 2),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claimant.email)) fail(400, 'Enter a valid email');
  if (b.goodFaith !== true || b.accurate !== true) fail(400, 'Tick both statements to send the notice');
  const id = /\/mix\/([^/?#]+)/.exec(String(b.url || ''))?.[1];
  const m = (id && mixById(decodeURIComponent(id))) || fail(400, 'Paste the link to the mix on Cueup');
  db.reports.push({ id: newId(), kind: 'mix', targetId: m.id, reason: 'copyright', details: claimant.work, claimant, reporterId: me?.id || null, at: now(), status: 'open' });
  save();
  emailAdmins('Copyright notice on Cueup', `${claimant.name} (${claimant.email}) sent a takedown notice for "${m.title}".\n\nReview it: ${BASE_URL}/admin`);
  sendMail(claimant.email, 'We received your copyright notice', `Hi ${claimant.name},\n\nWe've received your notice about "${m.title}" on Cueup and will review it shortly. We'll email you when it's done.\n\nCueup`);
  return { ok: true };
});

function reportSummary(r) {
  const t = reportTarget(r.kind, r.targetId);
  const who = id => { const u = userById(id); return u ? { name: u.name, handle: u.handle, email: u.email, disabled: !!u.disabledAt, strikes: u.strikes || 0 } : null; };
  const target = !t ? null
    : r.kind === 'mix' ? { title: t.title, url: `/mix/${t.id}`, status: t.status, owner: who(t.djId) }
    : r.kind === 'comment' ? { text: t.text, url: `/mix/${t.mixId}#comments`, owner: who(t.userId) }
    : r.kind === 'event' ? { title: t.title, url: `/event/${t.id}`, owner: who(t.hostId) }
    : { title: t.name, url: `/u/${t.handle}`, owner: who(t.id) };
  return { ...r, reasonLabel: REPORT_REASONS[r.reason], reporter: r.reporterId ? who(r.reporterId) : null, target };
}

route('GET', '/api/admin/reports', ({ me }) => {
  requireAdmin(me);
  const list = [...db.reports].sort((a, b) => (a.status === 'open') - (b.status === 'open') || b.at - a.at).reverse();
  return { reports: list.filter(r => r.status === 'open').concat(list.filter(r => r.status !== 'open').slice(0, 50)).map(reportSummary) };
});

route('POST', '/api/admin/reports/:id', async ({ req, params, me }) => {
  requireAdmin(me);
  const r = db.reports.find(x => x.id === params.id) || fail(404, 'Report not found');
  const { action } = await readJson(req);
  const t = reportTarget(r.kind, r.targetId);
  const ownerId = !t ? null : r.kind === 'mix' ? t.djId : r.kind === 'comment' ? t.userId : r.kind === 'event' ? t.hostId : t.id;
  const owner = ownerId && userById(ownerId);
  const suspend = (u, why) => {
    if (!u || u.disabledAt || isAdmin(u)) return;
    u.disabledAt = now();
    endSessionsFor(u);
    sendMail(u.email, 'Your Cueup account has been suspended', `Hi ${u.name},\n\nYour account has been suspended (${why}). If you think this is a mistake, reply to this email.\n\nCueup`);
  };
  if (action === 'remove' || action === 'remove-copyright') {
    if (!t) fail(410, 'It’s already gone');
    if (r.kind === 'mix') {
      t.status = 'removed';
      const copyright = action === 'remove-copyright';
      if (copyright && owner) owner.strikes = (owner.strikes || 0) + 1;
      if (owner) sendMail(owner.email, `Your mix "${t.title}" was removed`, `Hi ${owner.name},\n\n"${t.title}" was removed from Cueup ${copyright ? `after a copyright notice. That's strike ${owner.strikes} of 3; accounts with three strikes are closed` : 'for breaking our rules'}.\n\nIf you think this is a mistake, reply to this email with your explanation.\n\nCueup`);
      if (copyright && r.claimant) sendMail(r.claimant.email, 'Your copyright notice', `Hi ${r.claimant.name},\n\nWe've removed "${t.title}" from Cueup following your notice.\n\nCueup`);
      if (copyright && owner?.strikes >= 3) suspend(owner, 'three copyright strikes');
    } else if (r.kind === 'comment') db.comments = db.comments.filter(c => c !== t);
    else if (r.kind === 'event') { db.events = db.events.filter(e => e !== t); db.rsvps = db.rsvps.filter(x => x.eventId !== t.id); for (const m of db.mixes) if (m.eventId === t.id) m.eventId = null; }
    else if (r.kind === 'user') suspend(t, 'after a report');
  } else if (action === 'suspend') suspend(owner, 'after a report');
  else if (action !== 'dismiss') fail(400, 'Unknown action');
  // Close every open report about the same thing.
  for (const x of db.reports) if (x.status === 'open' && x.kind === r.kind && x.targetId === r.targetId) Object.assign(x, { status: action === 'dismiss' ? 'dismissed' : 'actioned', action, resolvedBy: me.id, resolvedAt: now() });
  save();
  return { report: reportSummary(r) };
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
  if (b.becomePromoter && !me.promoter) me.promoter = { bio: '', links: { instagram: '', website: '' } };
  if (b.promoter && me.promoter) {
    if ('bio' in b.promoter) me.promoter.bio = str(b.promoter.bio, 600);
    if (b.promoter.links) me.promoter.links = { instagram: urlOrEmpty(b.promoter.links.instagram), website: urlOrEmpty(b.promoter.links.website) };
  }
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
  const djs = db.users.filter(u => u.dj && !u.disabledAt).map(u => pubDj(u, c, me)).sort((a, b) => b.followers - a.followers);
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
    djs: db.users.filter(u => u.dj && !u.disabledAt && u.dj.genres.includes(g.id)).map(u => pubDj(u, c, me)).sort((a, b) => b.followers - a.followers),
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
  if (me?.id !== e.hostId) { e.views = (e.views || 0) + 1; save(); }
  const x = eventCtx(me, e.city);
  const c = counts();
  return {
    event: pubEvent(e, x, { full: true }),
    lineup: e.lineup.map(userById).filter(u => u?.dj).map(u => pubDj(u, c, me)),
    goingSample: db.rsvps.filter(r => r.eventId === e.id).map(r => userById(r.userId)).filter(showsGoing).slice(-8).map(miniUser),
    more: db.events.filter(o => o.id !== e.id && o.date >= todayStr() && distanceKm(e, o) < 150).map(o => pubEvent(o, x)).sort(byDateTime).slice(0, 4),
    recordings: liveMixes().filter(m => m.eventId === e.id).sort((a, b) => b.createdAt - a.createdAt).map(m => pubMix(m, c)),
    past: e.date < todayStr(),
    own: me?.id === e.hostId,
  };
});

route('POST', '/api/events', async ({ req, me }) => {
  requireVerified(requireHost(me));
  const body = await readJson(req);
  const input = eventInput(body);
  const lineup = lineupInput(body, me) || (me.dj ? [me.id] : []);
  const id = newId();
  const e = { id, hostId: me.id, lineup, ...input, ...venueCoords(input.city, id + input.venue), baseGoing: 0, createdAt: now() };
  db.events.push(e);
  save();
  return { event: pubEvent(e, eventCtx(me)) };
});

route('PATCH', '/api/events/:id', async ({ req, params, me }) => {
  const e = ownEvent(me, params.id);
  const body = await readJson(req);
  const input = eventInput(body);
  const lineup = lineupInput(body, userById(e.hostId) || me);
  const moved = input.city !== e.city || input.venue !== e.venue;
  Object.assign(e, input, lineup ? { lineup } : {}, moved ? venueCoords(input.city, e.id + input.venue) : {});
  save();
  return { event: pubEvent(e, eventCtx(me)) };
});

route('DELETE', '/api/events/:id', ({ params, me }) => {
  const e = ownEvent(me, params.id);
  db.events = db.events.filter(x => x !== e);
  db.rsvps = db.rsvps.filter(r => r.eventId !== e.id);
  for (const m of db.mixes) if (m.eventId === e.id) m.eventId = null;
  save();
  return { ok: true };
});

// Saving is a private bookmark, separate from saying you're going.
route('POST', '/api/events/:id/save', ({ params, me }) => {
  requireUser(me);
  const e = db.events.find(x => x.id === params.id) || fail(404, 'Event not found');
  if (!db.eventSaves.some(x => x.userId === me.id && x.eventId === e.id)) db.eventSaves.push({ userId: me.id, eventId: e.id, at: now() });
  save();
  return { saved: true };
});
route('DELETE', '/api/events/:id/save', ({ params, me }) => {
  requireUser(me);
  db.eventSaves = db.eventSaves.filter(x => !(x.userId === me.id && x.eventId === params.id));
  save();
  return { saved: false };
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

// What the upload page pre-fills: the genre the DJ last published in, and their most recent cover.
route('GET', '/api/studio/upload-defaults', ({ me }) => {
  requireDj(me);
  const withCover = db.mixes.filter(m => m.djId === me.id && m.cover).sort((a, b) => b.createdAt - a.createdAt)[0];
  return {
    lastGenre: me.dj.lastGenre || me.dj.genres[0] || me.genres[0] || null,
    lastCover: withCover ? { mixId: withCover.id, title: withCover.title, url: `/media/covers/${withCover.cover}` } : null,
  };
});

// Past events (last year) this DJ hosted or played, for tagging an upload as the official recording.
route('GET', '/api/studio/nights', ({ me }) => {
  requireDj(me);
  const since = addDays(todayStr(), -365);
  const events = db.events.filter(e => (e.hostId === me.id || e.lineup.includes(me.id)) && e.date <= todayStr() && e.date >= since)
    .sort((a, b) => b.date.localeCompare(a.date)).map(e => ({ id: e.id, title: e.title, venue: e.venue, city: e.city, date: e.date }));
  return { events };
});

// Every upcoming event the signed-in user said they're going to, soonest first.
route('GET', '/api/plans', ({ me }) => {
  requireUser(me);
  const x = eventCtx(me);
  const events = db.rsvps.filter(r => r.userId === me.id).map(r => db.events.find(e => e.id === r.eventId))
    .filter(e => e && e.date >= todayStr()).sort(byDateTime).map(e => pubEvent(e, x));
  const saved = db.eventSaves.filter(r => r.userId === me.id).map(r => db.events.find(e => e.id === r.eventId))
    .filter(e => e && e.date >= todayStr() && !x.mine.has(e.id)).sort(byDateTime).map(e => pubEvent(e, x));
  return { events, saved };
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
    suggestions: db.users.filter(u => !u.dj && !u.disabledAt && u.id !== me.id && !following.has(u.id))
      .map(u => ({ u, s: (u.city === me.city ? 3 : 0) + u.genres.filter(g => me.genres.includes(g)).length }))
      .sort((a, b) => b.s - a.s).slice(0, 8).map(v => miniUser(v.u)),
  };
});

route('GET', '/api/mixes/:id', ({ params, me }) => {
  const m = mixById(params.id);
  if (!m || (!isLive(m) && m.djId !== me?.id && !isAdmin(me))) fail(404, 'Mix not found');
  const c = counts();
  const dj = userById(m.djId);
  return {
    mix: pubMix(m, c, { full: true }),
    upload: m.djId === me?.id && m.upload ? { received: partSize(m), total: m.upload.total, name: m.upload.name } : null,
    publishWanted: m.djId === me?.id ? !!m.publishWanted : undefined,
    dj: dj ? pubDj(dj, c, me) : null,
    liked: !!me && db.likes.some(l => l.userId === me.id && l.mixId === m.id),
    comments: db.comments.filter(x => x.mixId === m.id && !userById(x.userId)?.disabledAt).sort((a, b) => b.at - a.at).map(x => ({ ...x, user: miniUser(userById(x.userId) || { id: '', handle: '', name: 'Deleted user', city: '' }) })),
    more: liveMixes().filter(x => x.djId === m.djId && x.id !== m.id).sort((a, b) => b.createdAt - a.createdAt).map(x => pubMix(x, c)),
    related: liveMixes().filter(x => x.genre === m.genre && x.djId !== m.djId).sort((a, b) => b.plays - a.plays).slice(0, 12).map(x => pubMix(x, c)),
  };
});

route('POST', '/api/mixes', async ({ req, me }) => {
  requireVerified(requireDj(me));
  limit(`mix:${me.id}`, 40, HOUR);
  const b = await readJson(req);
  const duration = Number(b.duration);
  if (!(duration > 0 && duration < 24 * 3600)) fail(400, 'Could not read the audio length. Try an MP3 or M4A.');
  const m = {
    id: newId(), djId: me.id, title: str(b.title, 90, 1), genre: GENRE_INDEX[b.genre] ? b.genre : fail(400, 'Pick a genre'),
    description: str(b.description, 1500), tracks: parseTracklist(b.tracklist).filter(t => t.start < duration),
    duration, bpm: null, status: 'draft', audio: null, cover: null, createdAt: now(), plays: 0,
    eventId: recordingEvent(me, b.eventId),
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

// Resumable upload: the browser sends the file in pieces and can pick up from the last byte the server has.
const CHUNK_MAX = 16 * 1024 * 1024;
const partFile = m => path.join(AUDIO_DIR, `${m.id}.upload`);
const partSize = m => { try { return fs.statSync(partFile(m)).size; } catch { return 0; } };

function appendChunk(req, file, limit) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(file, { flags: 'a' });
    let size = 0, failed = false;
    const abort = err => { if (failed) return; failed = true; out.destroy(); reject(err); };
    req.on('data', ch => { size += ch.length; if (size > limit) { abort(new HttpError(413, 'Piece too large')); req.destroy(); } });
    req.on('error', abort);
    req.on('aborted', () => abort(new HttpError(400, 'Upload interrupted')));
    out.on('error', abort);
    out.on('finish', () => { if (!failed) resolve(size); });
    req.pipe(out);
  });
}

function goLive(m, me) {
  m.status = 'live';
  m.createdAt = now();
  delete m.publishWanted;
  me.dj.lastGenre = m.genre;
}

route('GET', '/api/mixes/:id/audio/status', ({ params, me }) => {
  const m = ownMix(me, params.id);
  if (m.audio && !m.upload) return { received: 0, total: 0, done: true };
  return { received: partSize(m), total: m.upload?.total || 0, name: m.upload?.name || null, done: false };
});

route('PUT', '/api/mixes/:id/audio/chunk', async ({ req, url, params, me }) => {
  const m = ownMix(me, params.id);
  const offset = Number(url.searchParams.get('offset'));
  const total = Number(url.searchParams.get('total'));
  const type = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
  const ext = AUDIO_EXT[type] || fail(415, 'Upload an MP3, M4A, WAV, FLAC or OGG file');
  if (!(total > 0)) fail(400, 'Missing file size');
  if (total > MAX_AUDIO) fail(413, 'Mixes can be up to 600 MB');
  if (!Number.isInteger(offset) || offset < 0) fail(400, 'Bad offset');
  if (offset === 0) {
    fs.rmSync(partFile(m), { force: true });
    m.upload = { total, ext, name: str(url.searchParams.get('name') || '', 200) };
  }
  const u = m.upload || fail(409, 'Start the upload again');
  if (u.total !== total || u.ext !== ext) fail(409, 'That’s a different file. Start the upload again.');
  const have = partSize(m);
  // Out of step (a piece was lost or repeated): tell the browser where to carry on from.
  if (offset !== have) { req.resume(); return { received: have, total, done: false }; }
  await appendChunk(req, partFile(m), Math.min(CHUNK_MAX, total - offset));
  const received = partSize(m);
  if (received < total) { save(); return { received, total, done: false }; }
  if (received > total) { fs.rmSync(partFile(m), { force: true }); delete m.upload; save(); fail(409, 'The upload got mixed up. Start it again.'); }
  const name = `${m.id}-${crypto.randomBytes(4).toString('hex')}.${u.ext}`;
  fs.renameSync(partFile(m), path.join(AUDIO_DIR, name));
  removeFile(AUDIO_DIR, m.audio);
  m.audio = name;
  delete m.upload;
  if (m.publishWanted) goLive(m, me);
  save();
  return { received, total, done: true, mix: pubMix(m, counts(), { full: true }) };
});

// Publish now if the audio is in; otherwise go live the moment the upload finishes.
route('POST', '/api/mixes/:id/publish', ({ params, me }) => {
  const m = ownMix(requireVerified(me), params.id);
  if (m.status === 'removed') fail(403, 'This mix was taken down and can’t be published again');
  if (m.status === 'live') return { mix: pubMix(m, counts(), { full: true }) };
  if (m.audio && !m.upload) goLive(m, me); else m.publishWanted = true;
  save();
  return { mix: pubMix(m, counts(), { full: true }), waiting: m.status !== 'live' };
});

// Reuse the cover from another of the DJ's mixes.
route('POST', '/api/mixes/:id/cover-from/:other', ({ params, me }) => {
  const m = ownMix(me, params.id), o = ownMix(me, params.other);
  if (!o.cover) fail(400, 'That mix has no cover');
  const name = `${m.id}-${crypto.randomBytes(4).toString('hex')}${path.extname(o.cover)}`;
  fs.copyFileSync(path.join(COVER_DIR, o.cover), path.join(COVER_DIR, name));
  removeFile(COVER_DIR, m.cover);
  m.cover = name;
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
  if ('eventId' in b) m.eventId = recordingEvent(me, b.eventId);
  if ('peaks' in b) m.peaks = Array.isArray(b.peaks) && b.peaks.length <= 400 && b.peaks.every(v => Number.isInteger(v) && v >= 0 && v <= 255) ? b.peaks : fail(400, 'Bad waveform');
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
  fs.rmSync(partFile(m), { force: true });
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
  requireVerified(me);
  limit(`comment:${me.id}`, 20, 10 * 60e3, 'You’re commenting a lot. Take a breather and try again soon.');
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
  const u = userByHandle(params.handle);
  if (!u || u.disabledAt) fail(404, 'Profile not found');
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
      promoter: u.promoter ? { bio: u.promoter.bio, links: u.promoter.links } : null,
    },
    listening: p && p.live && mixById(p.mixId) ? pubMix(mixById(p.mixId), c) : null,
    mixes: u.dj ? db.mixes.filter(m => m.djId === u.id && (isLive(m) || own)).sort((a, b) => b.createdAt - a.createdAt).map(m => pubMix(m, c)) : [],
    recent, hearted,
    followingDjs: followingUsers.filter(x => x.dj).slice(0, 20).map(x => pubDj(x, c, me)),
    friends: followingUsers.filter(x => !x.dj).slice(0, 20).map(miniUser),
    events: db.events.filter(e => e.date >= todayStr() && (e.lineup.includes(u.id) || e.hostId === u.id)).sort(byDateTime).map(e => pubEvent(e, eventCtx(me))),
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
    djs: db.users.filter(u => u.dj && !u.disabledAt && (has(u.name) || has(CITY_INDEX[u.city]?.name) || u.dj.genres.some(g => has(GENRE_INDEX[g].name)))).map(u => pubDj(u, c, me)),
    people: db.users.filter(u => !u.dj && !u.staff && !u.disabledAt && u.id !== me?.id && (has(u.name) || has(u.handle))).slice(0, 20).map(miniUser),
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
  const djs = db.users.filter(u => u.dj && !u.disabledAt && u.id !== me.id)
    .map(u => ({ u, s: u.dj.genres.filter(g => me.genres.includes(g)).length * 2 + (distanceKm(here, CITY_INDEX[u.city]) < 300 ? 3 : 0) + Math.log10(followerCount(u, c)) }))
    .sort((a, b) => b.s - a.s).slice(0, 12).map(x => ({ ...pubDj(x.u, c, me), km: Math.round(distanceKm(here, CITY_INDEX[x.u.city])) }));
  const people = db.users.filter(u => !u.dj && !u.disabledAt && u.id !== me.id)
    .map(u => ({ u, s: (u.city === me.city ? 3 : 0) + u.genres.filter(g => me.genres.includes(g)).length }))
    .sort((a, b) => b.s - a.s).slice(0, 8).map(x => ({ ...miniUser(x.u), following: isFollowing(me, x.u) }));
  return { djs, people };
});

/* ---------- promoter dashboard ---------- */

// Day-by-day counts for the last `days` days, oldest first.
function daily(list, days, at = x => x.at) {
  const start = new Date(todayStr() + 'T00:00:00Z').getTime() - (days - 1) * DAY;
  const out = Array.from({ length: days }, (_, i) => ({ date: new Date(start + i * DAY).toISOString().slice(0, 10), n: 0 }));
  for (const x of list) { const i = Math.floor((at(x) - start) / DAY); if (i >= 0 && i < days) out[i].n++; }
  return out;
}

route('GET', '/api/promoter', ({ me }) => {
  requireHost(me);
  const x = eventCtx(me);
  const mine = db.events.filter(e => e.hostId === me.id);
  const ids = new Set(mine.map(e => e.id));
  const saves = {};
  for (const v of db.eventSaves) if (ids.has(v.eventId)) saves[v.eventId] = (saves[v.eventId] || 0) + 1;
  const weekAgo = now() - 7 * DAY;
  const row = e => ({
    ...pubEvent(e, x), views: e.views || 0, saves: saves[e.id] || 0, past: e.date < todayStr(),
    newGoing: db.rsvps.filter(r => r.eventId === e.id && r.at > weekAgo).length,
    recordings: db.mixes.filter(m => m.eventId === e.id && isLive(m)).length,
  });
  const upcoming = mine.filter(e => e.date >= todayStr()).sort(byDateTime).map(row);
  const past = mine.filter(e => e.date < todayStr()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20).map(row);
  return {
    totals: {
      upcoming: upcoming.length, going: upcoming.reduce((a, e) => a + e.going, 0), views: upcoming.reduce((a, e) => a + e.views, 0),
      saves: upcoming.reduce((a, e) => a + e.saves, 0), followers: followerCount(me, counts()),
    },
    rsvpsByDay: daily(db.rsvps.filter(r => ids.has(r.eventId)), 30),
    upcoming, past,
  };
});

// DJs to add to a lineup.
route('GET', '/api/djs', ({ url }) => {
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const ids = (url.searchParams.get('ids') || '').split(',').filter(Boolean);
  const list = ids.length ? ids.map(userById).filter(u => u?.dj)
    : db.users.filter(u => u.dj && !u.disabledAt && (!q || u.name.toLowerCase().includes(q) || u.handle.includes(q))).slice(0, 12);
  return { djs: list.map(miniUser) };
});

/* ---------- admin dashboard ---------- */

const roleOf = u => (u.staff ? 'staff' : u.promoter ? 'promoter' : u.dj ? 'dj' : 'listener');

route('GET', '/api/admin/overview', ({ me }) => {
  requireAdmin(me);
  const people = db.users.filter(u => !u.staff);
  const since30 = now() - 30 * DAY;
  const plays30 = db.plays.filter(p => p.at > since30);
  const byMix = {}, byGenre = {}, byCity = {};
  for (const p of plays30) byMix[p.mixId] = (byMix[p.mixId] || 0) + 1;
  for (const [id, n] of Object.entries(byMix)) { const m = mixById(id); if (m) byGenre[m.genre] = (byGenre[m.genre] || 0) + n; }
  for (const u of people) byCity[u.city] = (byCity[u.city] || 0) + 1;
  const c = counts();
  const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
  return {
    totals: {
      users: people.length, listeners: people.filter(u => !u.dj && !u.promoter).length, djs: people.filter(u => u.dj).length, promoters: people.filter(u => u.promoter).length,
      newUsers7: people.filter(u => u.createdAt > now() - 7 * DAY).length, suspended: people.filter(u => u.disabledAt).length,
      unverified: people.filter(u => !u.emailVerified && !u.demo).length,
      mixes: db.mixes.filter(m => m.status === 'live').length, drafts: db.mixes.filter(m => m.status === 'draft').length, removed: db.mixes.filter(m => m.status === 'removed').length,
      upcomingEvents: db.events.filter(e => e.date >= todayStr()).length, plays30: plays30.length, rsvps: db.rsvps.length,
      openReports: db.reports.filter(r => r.status === 'open').length, liveNow: lives.size,
    },
    signups: daily(people, 30, u => u.createdAt),
    plays: daily(plays30, 30),
    rsvps: daily(db.rsvps, 30),
    topMixes: top(byMix, 8).map(([id, n]) => ({ ...pubMix(mixById(id), c), recentPlays: n })).filter(m => m.id),
    topGenres: top(byGenre, 8).map(([id, n]) => ({ id, name: GENRE_INDEX[id]?.name || id, plays: n })),
    topCities: top(byCity, 8).map(([id, n]) => ({ id, name: CITY_INDEX[id]?.name || id, users: n })),
  };
});

const page = url => ({ q: (url.searchParams.get('q') || '').trim().toLowerCase(), offset: Math.max(0, +url.searchParams.get('offset') || 0), size: 50 });

route('GET', '/api/admin/users', ({ url, me }) => {
  requireAdmin(me);
  const { q, offset, size } = page(url);
  const role = url.searchParams.get('role') || '';
  const mixes = {}, events = {};
  for (const m of db.mixes) mixes[m.djId] = (mixes[m.djId] || 0) + 1;
  for (const e of db.events) events[e.hostId] = (events[e.hostId] || 0) + 1;
  const list = db.users.filter(u => (!q || u.name.toLowerCase().includes(q) || u.email.includes(q) || u.handle.includes(q))
    && (!role || (role === 'suspended' ? u.disabledAt : roleOf(u) === role))).sort((a, b) => b.createdAt - a.createdAt);
  return {
    total: list.length,
    users: list.slice(offset, offset + size).map(u => ({
      ...miniUser(u), email: u.email, role: roleOf(u), createdAt: u.createdAt, verified: !!u.emailVerified || !!u.demo, demo: !!u.demo,
      suspended: !!u.disabledAt, strikes: u.strikes || 0, mixes: mixes[u.id] || 0, events: events[u.id] || 0, admin: isAdmin(u),
    })),
  };
});

route('POST', '/api/admin/users/:id', async ({ req, params, me }) => {
  requireAdmin(me);
  const u = userById(params.id) || fail(404, 'User not found');
  const { action } = await readJson(req);
  if (u.id === me.id || isAdmin(u)) fail(400, 'You can’t change an admin account here');
  if (action === 'suspend') { u.disabledAt = now(); endSessionsFor(u); }
  else if (action === 'restore') { delete u.disabledAt; u.strikes = 0; }
  else if (action === 'verify') u.emailVerified = true;
  else if (action === 'make-promoter') u.promoter ||= { bio: '', links: { instagram: '', website: '' } };
  else if (action === 'remove-promoter') u.promoter = null;
  else fail(400, 'Unknown action');
  save();
  return { ok: true };
});

route('GET', '/api/admin/mixes', ({ url, me }) => {
  requireAdmin(me);
  const { q, offset, size } = page(url);
  const status = url.searchParams.get('status') || '';
  const c = counts();
  const list = db.mixes.filter(m => (!status || m.status === status) && (!q || m.title.toLowerCase().includes(q) || userById(m.djId)?.name.toLowerCase().includes(q)))
    .sort((a, b) => b.createdAt - a.createdAt);
  return { total: list.length, mixes: list.slice(offset, offset + size).map(m => ({ ...pubMix(m, c), hasAudio: !!m.audio })) };
});

route('POST', '/api/admin/mixes/:id', async ({ req, params, me }) => {
  requireAdmin(me);
  const m = mixById(params.id) || fail(404, 'Mix not found');
  const { action } = await readJson(req);
  if (action === 'remove') m.status = 'removed';
  else if (action === 'restore') m.status = m.audio || userById(m.djId)?.demo ? 'live' : 'draft';
  else fail(400, 'Unknown action');
  save();
  return { status: m.status };
});

route('GET', '/api/admin/events', ({ url, me }) => {
  requireAdmin(me);
  const { q, offset, size } = page(url);
  const when = url.searchParams.get('when') || 'upcoming';
  const x = eventCtx(me);
  const list = db.events.filter(e => (when === 'past' ? e.date < todayStr() : e.date >= todayStr())
    && (!q || e.title.toLowerCase().includes(q) || e.venue.toLowerCase().includes(q) || userById(e.hostId)?.name.toLowerCase().includes(q)))
    .sort(when === 'past' ? (a, b) => b.date.localeCompare(a.date) : byDateTime);
  return { total: list.length, events: list.slice(offset, offset + size).map(e => ({ ...pubEvent(e, x), views: e.views || 0 })) };
});

route('DELETE', '/api/admin/events/:id', ({ params, me }) => {
  requireAdmin(me);
  const e = db.events.find(x => x.id === params.id) || fail(404, 'Event not found');
  db.events = db.events.filter(x => x !== e);
  db.rsvps = db.rsvps.filter(r => r.eventId !== e.id);
  db.eventSaves = db.eventSaves.filter(r => r.eventId !== e.id);
  for (const m of db.mixes) if (m.eventId === e.id) m.eventId = null;
  save();
  return { ok: true };
});

/* ---------- app sign-in (iOS and Android) ---------- */

// Native apps sign in for a token and send it as "Authorization: Bearer <token>". It's the same session store as the website.
function appToken(u, device) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.sessions[hashToken(token)] = { userId: u.id, at: now(), app: str(device || 'app', 60) };
  save();
  return token;
}

route('POST', '/api/auth/token', async ({ req }) => {
  const b = await readJson(req);
  const email = String(b.email || '').trim().toLowerCase();
  limit(`login-ip:${clientIp(req)}`, 30, 15 * 60e3);
  limit(`login:${email}`, 10, 15 * 60e3, 'Too many tries for this account. Wait 15 minutes or reset your password.');
  const u = db.users.find(x => x.email === email);
  if (!u || u.demo || !checkPassword(u, String(b.password || ''))) fail(401, 'Email or password is incorrect');
  if (u.disabledAt) fail(403, 'This account has been suspended');
  return { token: appToken(u, b.device), expiresInDays: SESSION_DAYS, user: meFull(u) };
});

route('DELETE', '/api/auth/token', ({ req }) => {
  const tok = bearerToken(req);
  if (tok) { delete db.sessions[hashToken(tok)]; save(); }
  return { ok: true };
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
  if (!DEMO) return [];
  const slot = Math.floor(now() / DEMO_SLOT);
  const r = rng('live:' + slot);
  const eligible = db.users.filter(u => u.dj && !u.disabledAt && u.demo && !u.demoLogin && liveMixes().some(m => m.djId === u.id));
  // Always keep one of the demo listener's followed DJs on air so "Following" has someone.
  const regulars = ['lagoon-kid', 'umoya-sound', 'eko-groove', 'nightbus', 'soweto-sessions'].map(userByHandle).filter(Boolean);
  const chosen = new Set(regulars.length ? [regulars[slot % regulars.length]] : []);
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
  requireVerified(requireDj(me));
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
  requireVerified(me);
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
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  if (SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (!url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, url.pathname);
  }
  try {
    // Version 1 of the API is the current one; apps call /api/v1/… so later changes can live alongside.
    if (url.pathname.startsWith('/api/v1/')) url.pathname = '/api/' + url.pathname.slice(8);
    // Every state-changing request must come from our own scripts (blocks cross-site form posts).
    // Apps using a bearer token aren't exposed to that, since browsers never add the header on their own.
    if (req.method !== 'GET' && req.headers['x-cueup'] !== '1' && !bearerToken(req) && url.pathname !== '/api/auth/token') fail(403, 'Forbidden');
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

server.listen(PORT, () => console.log(`Cueup running at ${BASE_URL}${DEMO ? ' (demo mode)' : ''}`));
