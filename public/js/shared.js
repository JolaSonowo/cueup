/* Shared by the browser and the server: genres, cities, seeded randomness and generated artwork. */

export function hashStr(s) {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

export function rng(seed) {
  let a = typeof seed === 'string' ? hashStr(seed) : seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// Ordered roughly by how big each sound is on the global club circuit.
export const GENRES = [
  { id: 'tech-house',     name: 'Tech House',             bpm: 127, colors: ['#ff5b2e', '#ffd23f', '#3a1dd1'], blurb: 'Rolling basslines, chopped vocals and festival-sized grooves.' },
  { id: 'house',          name: 'House',                  bpm: 124, colors: ['#ff3d6e', '#ff9a3c', '#4a1fb8'], blurb: 'Four-on-the-floor grooves from Chicago basements to Ibiza terraces.' },
  { id: 'melodic-techno', name: 'Melodic House & Techno', bpm: 123, colors: ['#5b6bff', '#b86bff', '#0a0f2c'], blurb: 'Emotional synths and hypnotic builds, from Tulum sunsets to open-air sunrises.' },
  { id: 'afro-house',     name: 'Afro House',             bpm: 122, colors: ['#ff7a1a', '#b8520a', '#0f6b3a'], blurb: 'Hypnotic percussion and spiritual chords for sunrise dancefloors.' },
  { id: 'amapiano',       name: 'Amapiano',               bpm: 113, colors: ['#1fd39a', '#ffb020', '#2458ff'], blurb: 'Log drums, jazzy keys and slow-burning builds from South Africa.' },
  { id: 'techno',         name: 'Techno',                 bpm: 132, colors: ['#35e0ff', '#3b4a5e', '#0a0f1c'], blurb: 'Relentless machines, dark rooms and peak-time pressure.' },
  { id: 'deep-house',     name: 'Deep House',             bpm: 120, colors: ['#2ec5b6', '#1e5bff', '#0c1a2a'], blurb: 'Warm chords, deep subs and rooftop-at-golden-hour energy.' },
  { id: 'dnb',            name: 'Drum & Bass',            bpm: 174, colors: ['#ff3fb4', '#5b5bff', '#06707f'], blurb: 'Rolling breaks and heavy bass at 174.' },
  { id: 'ukg',            name: 'UK Garage',              bpm: 133, colors: ['#c8f73d', '#23b5ff', '#131a3a'], blurb: 'Two-step swing, bumping subs and silky vocals.' },
  { id: 'disco',          name: 'Disco & Nu-Disco',       bpm: 118, colors: ['#ffcf3f', '#ff4fa3', '#3b1266'], blurb: 'Funky basslines, strings and mirrorball moments.' },
  { id: 'afrobeats',      name: 'Afrobeats',              bpm: 104, colors: ['#ffd23f', '#ff5b14', '#c21a6b'], blurb: 'Bounce, highlife guitars and party anthems.' },
  { id: 'hiphop',         name: 'Hip-Hop & R&B',          bpm: 92,  colors: ['#b25bff', '#ff8a2a', '#1f1f26'], blurb: 'Club rap, R&B blends and throwbacks, mixed live.' },
];
export const GENRE_INDEX = Object.fromEntries(GENRES.map(g => [g.id, g]));

export const CITIES = [
  { id: 'london', name: 'London', country: 'UK', lat: 51.507, lng: -0.128 },
  { id: 'manchester', name: 'Manchester', country: 'UK', lat: 53.48, lng: -2.24 },
  { id: 'birmingham', name: 'Birmingham', country: 'UK', lat: 52.49, lng: -1.89 },
  { id: 'lagos', name: 'Lagos', country: 'Nigeria', lat: 6.524, lng: 3.379 },
  { id: 'abuja', name: 'Abuja', country: 'Nigeria', lat: 9.07, lng: 7.49 },
  { id: 'accra', name: 'Accra', country: 'Ghana', lat: 5.6, lng: -0.19 },
  { id: 'johannesburg', name: 'Johannesburg', country: 'South Africa', lat: -26.2, lng: 28.05 },
  { id: 'durban', name: 'Durban', country: 'South Africa', lat: -29.86, lng: 31.02 },
  { id: 'cape-town', name: 'Cape Town', country: 'South Africa', lat: -33.92, lng: 18.42 },
  { id: 'nairobi', name: 'Nairobi', country: 'Kenya', lat: -1.29, lng: 36.82 },
  { id: 'berlin', name: 'Berlin', country: 'Germany', lat: 52.52, lng: 13.4 },
  { id: 'amsterdam', name: 'Amsterdam', country: 'Netherlands', lat: 52.37, lng: 4.9 },
  { id: 'paris', name: 'Paris', country: 'France', lat: 48.86, lng: 2.35 },
  { id: 'ibiza', name: 'Ibiza', country: 'Spain', lat: 38.91, lng: 1.43 },
  { id: 'dubai', name: 'Dubai', country: 'UAE', lat: 25.2, lng: 55.27 },
  { id: 'new-york', name: 'New York', country: 'USA', lat: 40.71, lng: -74.01 },
  { id: 'chicago', name: 'Chicago', country: 'USA', lat: 41.88, lng: -87.63 },
  { id: 'detroit', name: 'Detroit', country: 'USA', lat: 42.33, lng: -83.05 },
  { id: 'los-angeles', name: 'Los Angeles', country: 'USA', lat: 34.05, lng: -118.24 },
  { id: 'toronto', name: 'Toronto', country: 'Canada', lat: 43.65, lng: -79.38 },
  { id: 'montreal', name: 'Montréal', country: 'Canada', lat: 45.5, lng: -73.57 },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', lat: 35.68, lng: 139.69 },
  { id: 'miami', name: 'Miami', country: 'USA', lat: 25.76, lng: -80.19 },
  { id: 'tulum', name: 'Tulum', country: 'Mexico', lat: 20.21, lng: -87.46 },
  { id: 'mexico-city', name: 'Mexico City', country: 'Mexico', lat: 19.43, lng: -99.13 },
  { id: 'sao-paulo', name: 'São Paulo', country: 'Brazil', lat: -23.55, lng: -46.63 },
  { id: 'barcelona', name: 'Barcelona', country: 'Spain', lat: 41.39, lng: 2.17 },
  { id: 'lisbon', name: 'Lisbon', country: 'Portugal', lat: 38.72, lng: -9.14 },
  { id: 'mykonos', name: 'Mykonos', country: 'Greece', lat: 37.45, lng: 25.33 },
  { id: 'sydney', name: 'Sydney', country: 'Australia', lat: -33.87, lng: 151.21 },
];
export const CITY_INDEX = Object.fromEntries(CITIES.map(c => [c.id, c]));

export function distanceKm(a, b) {
  if (!a || !b) return Infinity;
  const R = 6371, rad = x => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// A stable spot for a venue somewhere within ~7 km of its city centre.
export function venueCoords(cityId, seed) {
  const c = CITY_INDEX[cityId];
  const r = rng(seed + ':venue');
  const ang = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.065;
  return { lat: +(c.lat + d * Math.cos(ang)).toFixed(5), lng: +(c.lng + (d * Math.sin(ang)) / Math.cos((c.lat * Math.PI) / 180)).toFixed(5) };
}

export function nearestCity(lat, lng) {
  let best = CITIES[0], d = Infinity;
  for (const c of CITIES) { const k = distanceKm({ lat, lng }, c); if (k < d) { d = k; best = c; } }
  return best;
}

// Palette for generated cover art and avatars, seeded so it never changes for the same id.
export function makeArt(seed, colors) {
  const r = rng(seed + ':art');
  const c = colors.slice();
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  return { c1: c[0], c2: c[1], c3: c[2], x: 15 + Math.floor(r() * 70), y: 10 + Math.floor(r() * 50), ang: Math.floor(r() * 360), p: Math.floor(r() * 4) };
}
export const UPLOAD_COLORS = ['#c8f73d', '#7b6bff', '#17171f'];
export const USER_COLORS = [['#c8f73d', '#2a8c6a', '#101014'], ['#ff6b4a', '#7b2bff', '#141018'], ['#35e0ff', '#2d3bff', '#0c0f18'], ['#ffc53d', '#ff4f9a', '#1a0f14'], ['#9d8cff', '#ff8fd1', '#120f1a']];
export const userArt = id => makeArt(id, USER_COLORS[hashStr(id) % USER_COLORS.length]);
export const mixArt = m => makeArt(m.id, (GENRE_INDEX[m.genre] || { colors: UPLOAD_COLORS }).colors);

/* Demo tracklists are laid out in whole bars so the generated audio can switch "records" on each boundary. */
const T_WORDS1 = ['Midnight', 'Golden', 'Velvet', 'Neon', 'Slow', 'Electric', 'Paper', 'Distant', 'Sunday', 'Silver', 'Lost', 'Warm', 'Blue', 'Hidden', 'Open', 'Second', 'Late', 'Soft', 'Wild', 'Crystal', 'Honey', 'Broken', 'Liquid', 'Ancient'];
const T_WORDS2 = ['Hours', 'Tide', 'Motion', 'Signal', 'Garden', 'Fever', 'Letters', 'Horizon', 'Rooftop', 'Pulse', 'Rain', 'Engine', 'Dreams', 'Circuit', 'Harmony', 'Road', 'Echoes', 'Weather', 'Light', 'Ritual', 'River', 'Smoke', 'Frequency', 'Prayer'];
const A_SYL = ['ka', 'lo', 'mi', 'ra', 'ze', 'no', 'ta', 'vi', 'su', 'de', 'bo', 'ya', 'ne', 'fi', 'zu', 'ko', 'le', 'ma', 'ri', 'sa', 'jo', 'ba', 'te', 'wu'];
const VERSIONS = ['', '', '', '', ' (Extended Mix)', ' (Dub)', ' (Original Mix)', ' (Club Edit)', ' (Instrumental)', ' (VIP)'];

function fakeArtist(r) {
  const n = 2 + Math.floor(r() * 2);
  let s = '';
  for (let i = 0; i < n; i++) s += pick(r, A_SYL);
  return s[0].toUpperCase() + s.slice(1);
}

export function makeTracklist(id, bpm, minutes) {
  const r = rng(id + ':tracks');
  const barSec = 240 / bpm;
  const totalBars = Math.floor((minutes * 60) / barSec);
  const tracks = [];
  let cur = 0;
  while (cur < totalBars) {
    let len = 96 + 16 * Math.floor(r() * 5);
    if (totalBars - cur - len < 64) len = totalBars - cur;
    let artist = fakeArtist(r);
    if (r() < 0.25) artist += (r() < 0.5 ? ' & ' : ' feat. ') + fakeArtist(r);
    const title = (r() < 0.7 ? pick(r, T_WORDS1) + ' ' : '') + pick(r, T_WORDS2) + pick(r, VERSIONS);
    tracks.push({ title, artist, start: Math.round(cur * barSec * 100) / 100, startBar: cur, bars: len });
    cur += len;
  }
  return { tracks, duration: totalBars * barSec };
}

// Energy outline for the waveform strip. Demo mixes follow their arrangement (intro, breakdown, outro);
// uploads get a seeded texture.
export function waveform(mix, n = 120) {
  const r = rng(mix.id + ':wave');
  const out = [];
  let prev = 0.6;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * mix.duration;
    let base = 0.62;
    const tr = mix.tracks && mix.tracks.findLast ? mix.tracks.findLast(x => x.start <= t) : null;
    if (tr && tr.bars) {
      const barSec = 240 / mix.bpm;
      const bar = (t - tr.start) / barSec;
      const brk = 8 * Math.floor(tr.bars / 16);
      if (bar < 8) base = 0.42;
      else if (bar >= brk && bar < brk + 8) base = 0.28;
      else if (bar >= tr.bars - 8) base = 0.45;
    }
    const v = Math.min(1, Math.max(0.08, base + (r() - 0.5) * 0.45));
    prev = prev * 0.35 + v * 0.65;
    out.push(prev);
  }
  return out;
}
