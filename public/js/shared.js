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
  { id: 'abidjan', name: "Abidjan", country: "Côte d’Ivoire", lat: 5.36, lng: -4.01 },
  { id: 'abu-dhabi', name: "Abu Dhabi", country: "UAE", lat: 24.45, lng: 54.38 },
  { id: 'addis-ababa', name: "Addis Ababa", country: "Ethiopia", lat: 9.03, lng: 38.74 },
  { id: 'antwerp', name: "Antwerp", country: "Belgium", lat: 51.22, lng: 4.4 },
  { id: 'athens', name: "Athens", country: "Greece", lat: 37.98, lng: 23.73 },
  { id: 'atlanta', name: "Atlanta", country: "USA", lat: 33.75, lng: -84.39 },
  { id: 'auckland', name: "Auckland", country: "New Zealand", lat: -36.85, lng: 174.76 },
  { id: 'austin', name: "Austin", country: "USA", lat: 30.27, lng: -97.74 },
  { id: 'bali', name: "Bali", country: "Indonesia", lat: -8.65, lng: 115.22 },
  { id: 'bangkok', name: "Bangkok", country: "Thailand", lat: 13.76, lng: 100.5 },
  { id: 'beijing', name: "Beijing", country: "China", lat: 39.9, lng: 116.41 },
  { id: 'beirut', name: "Beirut", country: "Lebanon", lat: 33.89, lng: 35.5 },
  { id: 'belgrade', name: "Belgrade", country: "Serbia", lat: 44.79, lng: 20.45 },
  { id: 'bengaluru', name: "Bengaluru", country: "India", lat: 12.97, lng: 77.59 },
  { id: 'bogota', name: "Bogotá", country: "Colombia", lat: 4.71, lng: -74.07 },
  { id: 'boston', name: "Boston", country: "USA", lat: 42.36, lng: -71.06 },
  { id: 'brisbane', name: "Brisbane", country: "Australia", lat: -27.47, lng: 153.03 },
  { id: 'bristol', name: "Bristol", country: "UK", lat: 51.45, lng: -2.59 },
  { id: 'brussels', name: "Brussels", country: "Belgium", lat: 50.85, lng: 4.35 },
  { id: 'bucharest', name: "Bucharest", country: "Romania", lat: 44.43, lng: 26.1 },
  { id: 'budapest', name: "Budapest", country: "Hungary", lat: 47.5, lng: 19.04 },
  { id: 'buenos-aires', name: "Buenos Aires", country: "Argentina", lat: -34.6, lng: -58.38 },
  { id: 'cairo', name: "Cairo", country: "Egypt", lat: 30.04, lng: 31.24 },
  { id: 'cancun', name: "Cancún", country: "Mexico", lat: 21.16, lng: -86.85 },
  { id: 'casablanca', name: "Casablanca", country: "Morocco", lat: 33.57, lng: -7.59 },
  { id: 'cologne', name: "Cologne", country: "Germany", lat: 50.94, lng: 6.96 },
  { id: 'copenhagen', name: "Copenhagen", country: "Denmark", lat: 55.68, lng: 12.57 },
  { id: 'dakar', name: "Dakar", country: "Senegal", lat: 14.72, lng: -17.47 },
  { id: 'dallas', name: "Dallas", country: "USA", lat: 32.78, lng: -96.8 },
  { id: 'dar-es-salaam', name: "Dar es Salaam", country: "Tanzania", lat: -6.79, lng: 39.21 },
  { id: 'delhi', name: "Delhi", country: "India", lat: 28.61, lng: 77.21 },
  { id: 'denver', name: "Denver", country: "USA", lat: 39.74, lng: -104.99 },
  { id: 'doha', name: "Doha", country: "Qatar", lat: 25.29, lng: 51.53 },
  { id: 'dublin', name: "Dublin", country: "Ireland", lat: 53.35, lng: -6.26 },
  { id: 'edinburgh', name: "Edinburgh", country: "UK", lat: 55.95, lng: -3.19 },
  { id: 'frankfurt', name: "Frankfurt", country: "Germany", lat: 50.11, lng: 8.68 },
  { id: 'glasgow', name: "Glasgow", country: "UK", lat: 55.86, lng: -4.25 },
  { id: 'goa', name: "Goa", country: "India", lat: 15.3, lng: 74.12 },
  { id: 'guadalajara', name: "Guadalajara", country: "Mexico", lat: 20.66, lng: -103.35 },
  { id: 'hamburg', name: "Hamburg", country: "Germany", lat: 53.55, lng: 9.99 },
  { id: 'havana', name: "Havana", country: "Cuba", lat: 23.11, lng: -82.37 },
  { id: 'helsinki', name: "Helsinki", country: "Finland", lat: 60.17, lng: 24.94 },
  { id: 'ho-chi-minh-city', name: "Ho Chi Minh City", country: "Vietnam", lat: 10.82, lng: 106.63 },
  { id: 'hong-kong', name: "Hong Kong", country: "China", lat: 22.32, lng: 114.17 },
  { id: 'houston', name: "Houston", country: "USA", lat: 29.76, lng: -95.37 },
  { id: 'ibadan', name: "Ibadan", country: "Nigeria", lat: 7.38, lng: 3.95 },
  { id: 'istanbul', name: "Istanbul", country: "Türkiye", lat: 41.01, lng: 28.98 },
  { id: 'jakarta', name: "Jakarta", country: "Indonesia", lat: -6.21, lng: 106.85 },
  { id: 'kampala', name: "Kampala", country: "Uganda", lat: 0.35, lng: 32.58 },
  { id: 'kigali', name: "Kigali", country: "Rwanda", lat: -1.94, lng: 30.06 },
  { id: 'kingston', name: "Kingston", country: "Jamaica", lat: 17.97, lng: -76.79 },
  { id: 'kinshasa', name: "Kinshasa", country: "DR Congo", lat: -4.44, lng: 15.27 },
  { id: 'kuala-lumpur', name: "Kuala Lumpur", country: "Malaysia", lat: 3.14, lng: 101.69 },
  { id: 'kyiv', name: "Kyiv", country: "Ukraine", lat: 50.45, lng: 30.52 },
  { id: 'las-vegas', name: "Las Vegas", country: "USA", lat: 36.17, lng: -115.14 },
  { id: 'leeds', name: "Leeds", country: "UK", lat: 53.8, lng: -1.55 },
  { id: 'lima', name: "Lima", country: "Peru", lat: -12.05, lng: -77.04 },
  { id: 'luanda', name: "Luanda", country: "Angola", lat: -8.84, lng: 13.23 },
  { id: 'madrid', name: "Madrid", country: "Spain", lat: 40.42, lng: -3.7 },
  { id: 'manila', name: "Manila", country: "Philippines", lat: 14.6, lng: 120.98 },
  { id: 'marrakech', name: "Marrakech", country: "Morocco", lat: 31.63, lng: -7.99 },
  { id: 'marseille', name: "Marseille", country: "France", lat: 43.3, lng: 5.37 },
  { id: 'medellin', name: "Medellín", country: "Colombia", lat: 6.24, lng: -75.58 },
  { id: 'melbourne', name: "Melbourne", country: "Australia", lat: -37.81, lng: 144.96 },
  { id: 'milan', name: "Milan", country: "Italy", lat: 45.46, lng: 9.19 },
  { id: 'montevideo', name: "Montevideo", country: "Uruguay", lat: -34.9, lng: -56.16 },
  { id: 'mumbai', name: "Mumbai", country: "India", lat: 19.08, lng: 72.88 },
  { id: 'munich', name: "Munich", country: "Germany", lat: 48.14, lng: 11.58 },
  { id: 'naples', name: "Naples", country: "Italy", lat: 40.85, lng: 14.27 },
  { id: 'nashville', name: "Nashville", country: "USA", lat: 36.16, lng: -86.78 },
  { id: 'new-orleans', name: "New Orleans", country: "USA", lat: 29.95, lng: -90.07 },
  { id: 'osaka', name: "Osaka", country: "Japan", lat: 34.69, lng: 135.5 },
  { id: 'oslo', name: "Oslo", country: "Norway", lat: 59.91, lng: 10.75 },
  { id: 'perth', name: "Perth", country: "Australia", lat: -31.95, lng: 115.86 },
  { id: 'philadelphia', name: "Philadelphia", country: "USA", lat: 39.95, lng: -75.17 },
  { id: 'phoenix', name: "Phoenix", country: "USA", lat: 33.45, lng: -112.07 },
  { id: 'phuket', name: "Phuket", country: "Thailand", lat: 7.88, lng: 98.39 },
  { id: 'port-harcourt', name: "Port Harcourt", country: "Nigeria", lat: 4.82, lng: 7.03 },
  { id: 'port-of-spain', name: "Port of Spain", country: "Trinidad & Tobago", lat: 10.65, lng: -61.52 },
  { id: 'porto', name: "Porto", country: "Portugal", lat: 41.15, lng: -8.61 },
  { id: 'prague', name: "Prague", country: "Czechia", lat: 50.08, lng: 14.44 },
  { id: 'pretoria', name: "Pretoria", country: "South Africa", lat: -25.75, lng: 28.19 },
  { id: 'punta-cana', name: "Punta Cana", country: "Dominican Republic", lat: 18.58, lng: -68.4 },
  { id: 'rio-de-janeiro', name: "Rio de Janeiro", country: "Brazil", lat: -22.91, lng: -43.17 },
  { id: 'riyadh', name: "Riyadh", country: "Saudi Arabia", lat: 24.71, lng: 46.68 },
  { id: 'rome', name: "Rome", country: "Italy", lat: 41.9, lng: 12.5 },
  { id: 'rotterdam', name: "Rotterdam", country: "Netherlands", lat: 51.92, lng: 4.48 },
  { id: 'san-francisco', name: "San Francisco", country: "USA", lat: 37.77, lng: -122.42 },
  { id: 'san-juan', name: "San Juan", country: "Puerto Rico", lat: 18.47, lng: -66.11 },
  { id: 'santiago', name: "Santiago", country: "Chile", lat: -33.45, lng: -70.67 },
  { id: 'seattle', name: "Seattle", country: "USA", lat: 47.61, lng: -122.33 },
  { id: 'seoul', name: "Seoul", country: "South Korea", lat: 37.57, lng: 126.98 },
  { id: 'shanghai', name: "Shanghai", country: "China", lat: 31.23, lng: 121.47 },
  { id: 'singapore', name: "Singapore", country: "Singapore", lat: 1.35, lng: 103.82 },
  { id: 'split', name: "Split", country: "Croatia", lat: 43.51, lng: 16.44 },
  { id: 'stockholm', name: "Stockholm", country: "Sweden", lat: 59.33, lng: 18.07 },
  { id: 'taipei', name: "Taipei", country: "Taiwan", lat: 25.03, lng: 121.57 },
  { id: 'tbilisi', name: "Tbilisi", country: "Georgia", lat: 41.72, lng: 44.79 },
  { id: 'tel-aviv', name: "Tel Aviv", country: "Israel", lat: 32.09, lng: 34.78 },
  { id: 'valencia', name: "Valencia", country: "Spain", lat: 39.47, lng: -0.38 },
  { id: 'vancouver', name: "Vancouver", country: "Canada", lat: 49.28, lng: -123.12 },
  { id: 'vienna', name: "Vienna", country: "Austria", lat: 48.21, lng: 16.37 },
  { id: 'warsaw', name: "Warsaw", country: "Poland", lat: 52.23, lng: 21.01 },
  { id: 'washington-dc', name: "Washington, D.C.", country: "USA", lat: 38.91, lng: -77.04 },
  { id: 'zurich', name: "Zurich", country: "Switzerland", lat: 47.37, lng: 8.54 },
];
CITIES.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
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
  // Uploaded mixes carry a waveform measured from the real audio; resample it to the bars needed.
  if (mix.peaks?.length) {
    const p = mix.peaks, out = [];
    for (let i = 0; i < n; i++) {
      const from = Math.floor((i * p.length) / n), to = Math.max(from + 1, Math.floor(((i + 1) * p.length) / n));
      let peak = 0;
      for (let j = from; j < to; j++) peak = Math.max(peak, p[j]);
      out.push(Math.max(0.08, peak / 255));
    }
    return out;
  }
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
