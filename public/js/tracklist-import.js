/* Cueup: turn the tracklist a DJ's software already exports into Cueup's "0:00 Artist - Title" lines.
   Handles CUE sheets, Serato history (CSV), Traktor history (NML), Rekordbox exports (TXT),
   VirtualDJ tracklists and plain lists copied from places like 1001Tracklists. */

const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();

function splitArtistTitle(text) {
  const t = clean(text).replace(/^(?:#?\d{1,3}[.):\]]?\s+)(?=\S)/, '');
  const parts = t.split(/\s+[-–—]\s+/);
  return parts.length > 1 ? { artist: parts[0], title: parts.slice(1).join(' - ') } : { artist: '', title: t };
}

/** Seconds from a clock time such as 21:04:13, 9:04 PM or 21:04. */
function clockSeconds(s) {
  const m = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?m\.?)?\s*$/i.exec(s || '');
  if (!m) return null;
  let h = +m[1];
  if (m[4]) { const pm = /^p/i.test(m[4]); if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
  return h * 3600 + +m[2] * 60 + +(m[3] || 0);
}

/** Clock times (which can pass midnight) to seconds from the first track. */
function fromClock(rows) {
  let prev = null, day = 0;
  const abs = rows.map(r => { if (prev != null && r.clock < prev - 6 * 3600) day += 86400; prev = r.clock; return r.clock + day; });
  return rows.map((r, i) => ({ ...r, start: abs[i] - abs[0] }));
}

function parseCue(text) {
  const tracks = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const q = /"(.*)"/.exec(line)?.[1] ?? line.split(/\s+/).slice(1).join(' ');
    if (/^TRACK\s/i.test(line)) { cur = { artist: '', title: '', start: 0 }; tracks.push(cur); }
    else if (cur && /^TITLE\s/i.test(line)) cur.title = clean(q);
    else if (cur && /^PERFORMER\s/i.test(line)) cur.artist = clean(q);
    else if (cur && /^INDEX\s+01\s/i.test(line)) {
      const [mm, ss, ff] = line.split(/\s+/)[2].split(':').map(Number);
      cur.start = mm * 60 + ss + (ff || 0) / 75;
    }
  }
  return tracks.filter(t => t.title);
}

function parseDelimited(text) {
  const delim = text.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ',';
  const rows = [];
  // A small CSV reader that respects quotes.
  let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') inQ = false; else field += c; }
    else if (c === '"') inQ = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = (rows.shift() || []).map(h => clean(h).toLowerCase());
  const col = (...names) => head.findIndex(h => names.some(n => h === n || h.includes(n)));
  const ti = col('track title', 'title', 'name', 'song');
  const ai = col('artist');
  const si = col('start time', 'start');
  if (ti < 0) return null;
  const list = rows.map(r => ({ title: clean(r[ti]), artist: ai >= 0 ? clean(r[ai]) : '', clock: si >= 0 ? clockSeconds(clean(r[si]).split(' ').slice(-2).join(' ')) ?? clockSeconds(clean(r[si]).split(' ').pop()) : null }))
    .filter(r => r.title);
  // Serato puts the session itself on the first row, with no artist.
  if (list.length > 1 && !list[0].artist && list.slice(1).every(r => r.artist || r.clock != null) && /\d/.test(list[0].title) && list.length > 2) list.shift();
  const timed = list.filter(r => r.clock != null);
  if (timed.length === list.length && list.length) return fromClock(list).map(({ title, artist, start }) => ({ title, artist, start }));
  return list.map(({ title, artist }) => ({ title, artist, start: null }));
}

function parseNml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) return null;
  const keyOf = loc => (loc?.getAttribute('VOLUME') || '') + (loc?.getAttribute('DIR') || '') + (loc?.getAttribute('FILE') || '');
  const songs = new Map();
  for (const e of doc.querySelectorAll('COLLECTION > ENTRY')) songs.set(keyOf(e.querySelector('LOCATION')), { title: e.getAttribute('TITLE') || '', artist: e.getAttribute('ARTIST') || '' });
  const plays = [];
  for (const e of doc.querySelectorAll('PLAYLIST > ENTRY')) {
    const song = songs.get(e.querySelector('PRIMARYKEY')?.getAttribute('KEY') || '');
    const x = e.querySelector('EXTENDEDDATA');
    if (!song || !x || x.getAttribute('PLAYEDPUBLIC') === '0') continue;
    const d = +x.getAttribute('STARTDATE'), t = +x.getAttribute('STARTTIME');
    const at = (d ? Date.UTC(d >> 16, ((d >> 8) & 255) - 1, d & 255) / 1000 : 0) + (t || 0);
    plays.push({ ...song, at });
  }
  plays.sort((a, b) => a.at - b.at);
  return plays.map(p => ({ title: clean(p.title), artist: clean(p.artist), start: p.at - plays[0].at }));
}

function parseText(text) {
  const rows = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[-=_*]{3,}$/.test(line) || /^virtualdj history/i.test(line)) continue;
    // VirtualDJ: "21:14 : Artist - Title" (a clock time).
    let m = /^(\d{1,2}:\d{2})\s+:\s+(.+)$/.exec(line);
    if (m) { rows.push({ ...splitArtistTitle(m[2]), clock: clockSeconds(m[1]) }); continue; }
    // Timestamps into the mix: "12:34 Artist - Title", "[1:02:30] Artist - Title".
    m = /^(?:#?\d{1,3}[.)]\s*)?\[?((?:\d{1,2}:)?\d{1,3}:\d{2})\]?\s*[-–—.)]?\s*(.+)$/.exec(line);
    if (m) { const p = m[1].split(':').map(Number); rows.push({ ...splitArtistTitle(m[2]), start: p.reduce((a, v) => a * 60 + v, 0) }); continue; }
    rows.push({ ...splitArtistTitle(line), start: null });
  }
  if (rows.length && rows.every(r => r.clock != null)) return fromClock(rows).map(({ title, artist, start }) => ({ title, artist, start }));
  return rows.map(({ title, artist, start, clock }) => ({ title, artist, start: clock != null ? null : start }));
}

/**
 * Reads a tracklist file. Returns { tracks, format, estimated } where `estimated` means the file had
 * no timings, so tracks are spread evenly across the mix as a starting point.
 */
export function importTracklist(text, fileName = '', duration = 0) {
  const name = fileName.toLowerCase();
  let format, tracks;
  if (name.endsWith('.cue') || /^\s*(REM|PERFORMER|TITLE|FILE)\b[\s\S]*\bTRACK\s+\d+\s+AUDIO/im.test(text)) { format = 'CUE sheet'; tracks = parseCue(text); }
  else if (name.endsWith('.nml') || /<NML\b/.test(text)) { format = 'Traktor history'; tracks = parseNml(text); }
  else if (name.endsWith('.csv') || /\t/.test(text.split(/\r?\n/, 1)[0])) { format = name.endsWith('.csv') ? 'Serato history' : 'Rekordbox export'; tracks = parseDelimited(text); }
  if (!tracks) { format = 'tracklist'; tracks = parseText(text); }
  tracks = (tracks || []).filter(t => t.title).slice(0, 200);
  let estimated = false;
  if (tracks.length && tracks.some(t => t.start == null)) {
    estimated = true;
    const gap = duration && tracks.length ? duration / tracks.length : 300;
    tracks = tracks.map((t, i) => ({ ...t, start: Math.round(i * gap) }));
  }
  return { tracks: tracks.map(t => ({ ...t, start: Math.max(0, Math.round(t.start)) })), format, estimated };
}
