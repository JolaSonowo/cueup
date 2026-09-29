/* Demo world for a fresh database. Every DJ, listener, mix, venue and comment here is fictional.
   Demo accounts can't be logged into with a password; the "Try the demo" buttons use them. */
import crypto from 'node:crypto';
import { GENRE_INDEX, CITY_INDEX, makeTracklist, venueCoords, rng, pick } from '../public/js/shared.js';

const DAY = 86400000;

// handle, name, city, genres, bookable, bio
const DJS = [
  ['umoya-sound', 'Umoya Sound', 'durban', ['amapiano', 'afro-house'], true, 'Durban selector known for marathon Sunday sets that drift from soulful piano into deep log-drum territory.'],
  ['lagoon-kid', 'Lagoon Kid', 'lagos', ['afrobeats', 'amapiano'], true, 'Island-raised party starter blending street-pop, highlife and piano grooves into non-stop celebrations.'],
  ['nightbus', 'Nightbus', 'london', ['dnb'], true, 'Late-night rollers and liquid gems, mixed fast and tight on three decks.'],
  ['sister-sundown', 'Sister Sundown', 'chicago', ['house'], false, 'Gospel-tinged house from the South Side. Every set is a sermon.'],
  ['ferro', 'Ferro', 'berlin', ['techno'], false, 'Industrial textures, long blends and four-hour closing sets.'],
  ['amber-lane', 'Amber Lane', 'detroit', ['house', 'techno'], true, 'Motor City soul meets machine funk: warm pads over steel drums.'],
  ['sahara-drift', 'Sahara Drift', 'nairobi', ['afro-house'], true, 'Organic afro house built from field recordings, strings and hand percussion.'],
  ['low-tide-radio', 'Low Tide Radio', 'tokyo', ['lofi'], false, 'A tape-hiss radio station for 3am thoughts and rainy windows.'],
  ['brixton-blue', 'Brixton Blue', 'london', ['hiphop', 'dnb'], true, 'Crate-digger and scratch DJ bouncing between golden-era rap and jungle.'],
  ['mama-tembo', 'Mama Tembo', 'cape-town', ['afro-house', 'house'], true, 'Rooftop resident with a record bag full of deep, percussive grooves.'],
  ['velvet-static', 'Velvet Static', 'montreal', ['lofi', 'house', 'hiphop'], false, 'Disco loops, soft beats and everything warm in between.'],
  ['ojo-pulse', 'Ojo Pulse', 'accra', ['afrobeats', 'afro-house', 'amapiano'], true, 'Highlife heritage, modern drums. Accra’s favourite sunset DJ.'],
  ['kemi-kuts', 'Kemi Kuts', 'london', ['afrobeats', 'amapiano'], true, 'South London’s go-to for owambe energy: afrobeats, piano and a mic in hand.'],
  ['north-quarter', 'North Quarter', 'manchester', ['house', 'techno'], true, 'Warehouse house and acid-tinged techno from the Northern Quarter.'],
  ['eko-groove', 'Eko Groove', 'lagos', ['afro-house', 'afrobeats'], true, 'Beach-club afro house with a Lagos accent. Sunday sessions, every week.'],
  ['capital-kid', 'Capital Kid', 'abuja', ['afrobeats', 'hiphop'], true, 'Abuja party DJ: afrobeats, rap and the hits your aunties know.'],
  ['hudson-heat', 'Hudson Heat', 'new-york', ['house', 'hiphop'], true, 'Brooklyn loft parties, block-party rap and everything soulful.'],
  ['maple-rinse', 'Maple Rinse', 'toronto', ['dnb', 'hiphop'], false, 'Toronto jungle revivalist with a soft spot for 90s breaks.'],
  ['nova-noir', 'Nova Noir', 'paris', ['techno', 'house'], true, 'Dark, elegant techno for after-hours in the 11th.'],
  ['marina-sol', 'Marina Sol', 'ibiza', ['house', 'afro-house'], true, 'Sunset terrace sets on the white isle: warm, melodic and made for golden hour.'],
  ['soweto-sessions', 'Soweto Sessions', 'johannesburg', ['amapiano'], true, 'Private-school piano, log drums and vocal chops straight from Soweto.'],
];

// handle, title, dj, genre, minutes, days since release, plays
const MIXES = [
  ['sunday-lekker-4', 'Sunday Lekker Sessions Vol. 4', 'umoya-sound', 'amapiano', 62, 3, 184000],
  ['log-drum-theory', 'Log Drum Theory', 'umoya-sound', 'amapiano', 58, 21, 97000],
  ['private-piano-hour', 'Private Piano Hour', 'lagoon-kid', 'amapiano', 60, 9, 121000],
  ['township-sunset', 'Township Sunset', 'ojo-pulse', 'amapiano', 55, 40, 64000],
  ['rift-valley-sunrise', 'Rift Valley Sunrise', 'sahara-drift', 'afro-house', 74, 2, 142000],
  ['drums-of-the-coast', 'Drums of the Coast', 'mama-tembo', 'afro-house', 68, 12, 88000],
  ['terrace-set', 'Mountain Terrace Set', 'mama-tembo', 'afro-house', 90, 33, 156000],
  ['spirit-dance', 'Spirit Dance', 'sahara-drift', 'afro-house', 61, 55, 51000],
  ['accra-after-dark', 'Accra After Dark', 'ojo-pulse', 'afro-house', 57, 6, 73000],
  ['warehouse-sermon', 'Warehouse Sermon', 'sister-sundown', 'house', 66, 5, 203000],
  ['jackin-at-the-yard', 'Jackin’ at the Yard', 'sister-sundown', 'house', 52, 26, 79000],
  ['motor-city-soul', 'Motor City Soul', 'amber-lane', 'house', 63, 15, 110000],
  ['disco-lemonade', 'Disco Lemonade', 'velvet-static', 'house', 48, 8, 58000],
  ['cape-deep', 'Cape Deep', 'mama-tembo', 'house', 70, 48, 67000],
  ['concrete-hymns', 'Concrete Hymns', 'ferro', 'techno', 75, 4, 167000],
  ['4am-canal', '4AM Canal', 'ferro', 'techno', 68, 19, 92000],
  ['assembly-line', 'Assembly Line', 'amber-lane', 'techno', 60, 37, 71000],
  ['strobe-cathedral', 'Strobe Cathedral', 'ferro', 'techno', 82, 62, 138000],
  ['last-train-rollers', 'Last Train Rollers', 'nightbus', 'dnb', 58, 1, 95000],
  ['liquid-lanterns', 'Liquid Lanterns', 'nightbus', 'dnb', 64, 23, 81000],
  ['jungle-pressure', 'Jungle Pressure', 'brixton-blue', 'dnb', 50, 11, 66000],
  ['island-to-mainland', 'Island to Mainland', 'lagoon-kid', 'afrobeats', 55, 7, 176000],
  ['owambe-warmup', 'Owambe Warm-Up', 'lagoon-kid', 'afrobeats', 47, 29, 99000],
  ['highlife-reloaded', 'Highlife Reloaded', 'ojo-pulse', 'afrobeats', 52, 44, 54000],
  ['boom-bap-lunchbox', 'Boom Bap Lunchbox', 'brixton-blue', 'hiphop', 46, 10, 87000],
  ['south-london-cyphers', 'South London Cyphers', 'brixton-blue', 'hiphop', 51, 52, 61000],
  ['golden-era-mixtape', 'Golden Era Mixtape', 'velvet-static', 'hiphop', 58, 17, 72000],
  ['rainy-window-tapes', 'Rainy Window Tapes', 'low-tide-radio', 'lofi', 60, 2, 231000],
  ['study-hall-3am', 'Study Hall 3AM', 'low-tide-radio', 'lofi', 90, 14, 198000],
  ['snow-day-beats', 'Snow Day Beats', 'velvet-static', 'lofi', 55, 31, 83000],
  ['laundromat-radio', 'Laundromat Radio', 'low-tide-radio', 'lofi', 65, 41, 109000],
  ['peckham-owambe', 'Peckham Owambe', 'kemi-kuts', 'afrobeats', 58, 2, 88000],
  ['piano-in-the-park', 'Piano in the Park', 'kemi-kuts', 'amapiano', 64, 16, 71000],
  ['mill-city-acid', 'Mill City Acid', 'north-quarter', 'techno', 66, 5, 54000],
  ['northern-soul-house', 'Northern Soul House', 'north-quarter', 'house', 59, 27, 47000],
  ['landmark-sundays', 'Landmark Sundays', 'eko-groove', 'afro-house', 72, 4, 97000],
  ['detty-december-warmup', 'Detty December Warm-Up', 'eko-groove', 'afrobeats', 61, 35, 133000],
  ['capital-turn-up', 'Capital Turn-Up', 'capital-kid', 'afrobeats', 50, 8, 62000],
  ['brooklyn-loft-party', 'Brooklyn Loft Party', 'hudson-heat', 'house', 70, 6, 91000],
  ['block-party-breaks', 'Block Party Breaks', 'hudson-heat', 'hiphop', 48, 30, 58000],
  ['six-side-jungle', 'Six Side Jungle', 'maple-rinse', 'dnb', 55, 13, 49000],
  ['rive-gauche-after-hours', 'Rive Gauche After Hours', 'nova-noir', 'techno', 77, 9, 76000],
  ['golden-hour-terrace', 'Golden Hour Terrace', 'marina-sol', 'house', 80, 3, 148000],
  ['white-isle-afro', 'White Isle Afro', 'marina-sol', 'afro-house', 66, 22, 84000],
  ['soweto-private-school', 'Soweto Private School', 'soweto-sessions', 'amapiano', 63, 1, 116000],
  ['gauteng-log-drum-lab', 'Gauteng Log Drum Lab', 'soweto-sessions', 'amapiano', 57, 18, 79000],
];

const MOODS = {
  amapiano: 'Log drums, lazy piano chords and a slow-burning build, made for the braai that turns into an all-nighter.',
  'afro-house': 'Rolling percussion, deep chords and a sunrise-ready arc from start to finish.',
  afrobeats: 'Bouncy drums, sweet guitars and back-to-back party energy.',
  house: 'Warm basslines, soulful stabs and a groove that never lets go.',
  techno: 'Driving kicks, hypnotic loops and pressure that builds to the very last track.',
  dnb: 'Fast breaks, heavy subs and rollers that keep the room moving.',
  hiphop: 'Head-nod drums, dusty keys and blends straight from the crates.',
  lofi: 'Soft drums, tape hiss and mellow keys to focus, study or unwind.',
};

// handle, name, city, favourite genres
const LISTENERS = [
  ['ayo', 'Ayo', 'london', ['afrobeats', 'amapiano', 'afro-house']],
  ['tolu', 'Tolu', 'london', ['amapiano', 'afrobeats']],
  ['maya', 'Maya', 'london', ['dnb', 'house']],
  ['dele', 'Dele', 'london', ['afro-house', 'house']],
  ['sam', 'Sam', 'manchester', ['techno', 'house']],
  ['chidi', 'Chidi', 'lagos', ['afrobeats', 'afro-house']],
  ['zanele', 'Zanele', 'johannesburg', ['amapiano']],
  ['lena', 'Lena', 'berlin', ['techno']],
  ['marcus', 'Marcus', 'new-york', ['house', 'hiphop']],
  ['priya', 'Priya', 'toronto', ['lofi', 'dnb']],
  ['kwame', 'Kwame', 'accra', ['afrobeats', 'amapiano']],
  ['yuki', 'Yuki', 'tokyo', ['lofi']],
  ['ines', 'Inès', 'paris', ['techno', 'house']],
];

const COMMENTS = [
  'This transition is unreal 🔥', 'Played this at my birthday and everyone lost it', 'Track ID on this one please?',
  'Sunday mood sorted', 'Need this on repeat all week', 'The build into the drop 😮‍💨', 'Proper selection from start to finish',
  'Came for one track, stayed for the whole mix', 'The blend here is so clean', 'Commute soundtrack for the week ✅',
  'Can you drop the tracklist for this bit?', 'Rewound this three times', 'Booking you for our uni night!', 'Chef’s kiss on this section',
  'Who else is here after the party?', 'This bassline 🙌', 'Such a vibe', 'Perfect for the gym', 'Absolute scenes when this dropped live',
];
const GENRE_COMMENTS = {
  amapiano: ['Log drum heaven 🥁', 'Piano to the world 🎹'],
  'afro-house': ['Sunrise energy ☀️', 'Those percussions are spiritual'],
  afrobeats: ['Owambe approved 🇳🇬', 'Aunties would dance to this'],
  techno: ['Relentless. Love it', '4am in a warehouse, perfect'],
  dnb: ['Rollers all day', 'That reese bass 🤯'],
  lofi: ['Studying to this every night', 'So calming'],
  house: ['Pure house music all night long', 'That vocal!'],
  hiphop: ['Golden era vibes', 'Those scratches though'],
};

const VENUES = ['The Basement', 'Warehouse 9', 'Rooftop 21', 'Unit 4', 'The Yard', 'Lot 22', 'Sunset Deck', 'Pier Sixteen', 'The Engine Room', 'Studio Bar', 'Garden Club', 'Arch 7', 'The Greenhouse', 'Dockside', 'Hall 3', 'Courtyard Social'];

const EVENT_NAMES = {
  amapiano: ['Amapiano Sundays', 'Log Drum Social', 'Piano Picnic', 'Yano Night'],
  'afro-house': ['Afro House Sunset', 'Spirit Sessions', 'Sunrise Ritual', 'Drum Circle Day Party'],
  afrobeats: ['Owambe Night', 'Afrobeats Brunch', 'Detty Friday', 'Jollof & Jams'],
  house: ['Rooftop House Party', 'Deep Sundays', 'Jack Your Body', 'Disco Brunch'],
  techno: ['Warehouse Rave', 'Basement 4AM', 'Concrete Club Night', 'Industrial Night'],
  dnb: ['Jungle Night', 'Rollers Only', 'Bass Pressure', 'Liquid Social'],
  hiphop: ['Block Party', 'Throwback Thursday', 'Cypher Night', 'Boom Bap Social'],
  lofi: ['Lo-Fi Listening Party', 'Chill Beats Café', 'Beats & Coffee', 'Vinyl Afternoon'],
};
const EVENT_BLURBS = [
  'Doors open early, dancing until close. Come early for the warm-up.',
  'A proper night out with a sound system to match. Bring your friends.',
  'Good music, good people, no dress code. Just come ready to move.',
  'Our monthly favourite is back. Last one sold out, so don’t sleep on it.',
];
const PRICES = { UK: ['£', 5, 25], Nigeria: ['₦', 5000, 20000], Ghana: ['GH₵', 50, 200], 'South Africa': ['R', 100, 300], Kenya: ['KSh ', 1000, 3000], Germany: ['€', 10, 25], Netherlands: ['€', 10, 25], France: ['€', 10, 25], Spain: ['€', 20, 60], UAE: ['AED ', 50, 150], USA: ['$', 15, 40], Canada: ['CA$', 15, 40], Japan: ['¥', 2000, 4000] };
function priceFor(cityId, r) {
  if (r() < 0.25) return 'Free';
  const [cur, lo, hi] = PRICES[CITY_INDEX[cityId].country] || ['$', 10, 30];
  const step = hi >= 1000 ? 500 : 5;
  return cur + (Math.round((lo + r() * (hi - lo)) / step) * step).toLocaleString('en');
}

const newId = () => crypto.randomBytes(8).toString('base64url');

export function seed() {
  const now = Date.now();
  const r = rng('cueup-seed');
  const users = [], mixes = [], likes = [], follows = [], comments = [], plays = [], events = [], rsvps = [];
  const byHandle = {};
  const lockedPassword = () => ({ salt: crypto.randomBytes(16).toString('hex'), hash: crypto.randomBytes(64).toString('hex') });

  for (const [handle, name, city, genres, bookable, bio] of DJS) {
    const u = {
      id: newId(), handle, name, email: `${handle}@demo.cueup.invalid`, ...lockedPassword(), city, genres, demo: true,
      onboarded: true, createdAt: now - 400 * DAY,
      dj: {
        bio, genres, bookable, baseFollowers: Math.floor(3000 + r() * 40000),
        links: { booking: `bookings+${handle}@example.com`, instagram: '', soundcloud: '', website: '' },
      },
    };
    users.push(u); byHandle[handle] = u;
  }
  byHandle['kemi-kuts'].demoLogin = 'dj';

  for (const [id, title, dj, genre, minutes, daysAgo, playCount] of MIXES) {
    const g = GENRE_INDEX[genre];
    const bpm = g.bpm + Math.round((rng(id)() - 0.5) * 4);
    const { tracks, duration } = makeTracklist(id, bpm, minutes);
    const owner = byHandle[dj];
    mixes.push({
      id, title, genre, bpm, duration, tracks, djId: owner.id, status: 'live', audio: null, cover: null,
      description: `${minutes} minutes of ${g.name.toLowerCase()} from ${owner.name}. ${MOODS[genre]}`,
      createdAt: now - daysAgo * DAY - Math.floor(r() * DAY), plays: playCount, baseLikes: Math.floor(playCount * (0.03 + r() * 0.03)),
    });
  }

  for (const [handle, name, city, genres] of LISTENERS) {
    const u = { id: newId(), handle, name, email: `${handle}@demo.cueup.invalid`, ...lockedPassword(), city, genres, demo: true, onboarded: true, createdAt: now - 200 * DAY, dj: null };
    users.push(u); byHandle[handle] = u;
  }
  byHandle.ayo.demoLogin = 'listener';

  const listeners = users.filter(u => !u.dj);
  const djs = users.filter(u => u.dj);
  for (const u of listeners) {
    // Follow DJs in their genres or city.
    for (const d of djs) if ((d.dj.genres.some(g => u.genres.includes(g)) && r() < 0.45) || d.city === u.city) follows.push({ from: u.id, to: d.id, at: now - Math.floor(r() * 90) * DAY });
    // Friends: people in the same city, plus a few others.
    for (const o of listeners) if (o !== u && (o.city === u.city || r() < 0.2)) follows.push({ from: u.id, to: o.id, at: now - Math.floor(r() * 90) * DAY });
    const fav = mixes.filter(m => u.genres.includes(m.genre));
    for (const m of fav) if (r() < 0.4) likes.push({ userId: u.id, mixId: m.id, at: now - Math.floor(r() * 20 * DAY) });
    for (let i = 0; i < 6; i++) plays.push({ userId: u.id, mixId: pick(r, fav).id, at: now - Math.floor(r() * 3 * DAY) });
  }
  // Ayo (the demo listener) follows all London friends and a spread of DJs so the demo feed has plenty going on.
  const ayo = byHandle.ayo;
  for (const h of ['tolu', 'maya', 'dele', 'chidi', 'sam', 'zanele', 'kwame', 'kemi-kuts', 'lagoon-kid', 'umoya-sound', 'eko-groove', 'nightbus', 'soweto-sessions']) {
    if (!follows.some(f => f.from === ayo.id && f.to === byHandle[h].id)) follows.push({ from: ayo.id, to: byHandle[h].id, at: now - 10 * DAY });
  }
  plays.sort((a, b) => a.at - b.at);

  for (const m of mixes) {
    const n = Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const u = pick(r, listeners);
      const text = r() < 0.3 ? pick(r, GENRE_COMMENTS[m.genre]) : pick(r, COMMENTS);
      const at = Math.max(m.createdAt + 3600e3, now - Math.floor(r() * 10 * DAY));
      comments.push({ id: newId(), mixId: m.id, userId: u.id, text, t: r() < 0.7 ? Math.floor(r() * (m.duration - 60)) : null, at: Math.min(at, now) });
    }
  }
  comments.sort((a, b) => a.at - b.at);

  // Events: 1-3 per DJ, mostly in their home city, over the next six weeks. Lineups add a DJ who shares a genre.
  for (const d of djs) {
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const city = r() < 0.85 ? d.city : pick(r, djs).city;
      const genre = pick(r, d.dj.genres);
      const guest = pick(r, djs.filter(o => o !== d && o.dj.genres.includes(genre)).concat([d]));
      const id = newId();
      events.push({
        id, title: pick(r, EVENT_NAMES[genre]), hostId: d.id, lineup: [...new Set([d.id, guest.id])], genre,
        date: new Date(now + Math.floor(1 + r() * 42) * DAY).toISOString().slice(0, 10), time: pick(r, ['14:00', '18:00', '20:00', '21:00', '22:00', '23:00']),
        venue: pick(r, VENUES), city, ...venueCoords(city, id), price: priceFor(city, r), link: '', description: pick(r, EVENT_BLURBS),
        baseGoing: Math.floor(15 + r() * 380), demo: true, createdAt: now - Math.floor(r() * 10) * DAY,
      });
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date));
  for (const u of listeners) {
    for (const e of events) if (e.city === u.city && r() < 0.45) rsvps.push({ userId: u.id, eventId: e.id, at: now - Math.floor(r() * 5) * DAY });
  }

  return { version: 2, createdAt: now, users, mixes, likes, follows, comments, plays, events, rsvps, presence: {}, sessions: {} };
}
