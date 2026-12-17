/* Demo world for a fresh database. Every DJ, listener, mix, venue and comment here is fictional.
   Demo accounts can't be logged into with a password; the "Try the demo" buttons use them. */
import crypto from 'node:crypto';
import { GENRE_INDEX, CITY_INDEX, makeTracklist, venueCoords, rng, pick } from '../public/js/shared.js';

const DAY = 86400000;

// handle, name, city, genres, bookable, bio. All fictional, styled after scenes around the world.
const DJS = [
  ['rico-vela', 'Rico Vela', 'miami', ['tech-house', 'house'], true, 'Miami pool-party regular. Big basslines, bigger drops, zero filler.'],
  ['kade-mercer', 'Kade Mercer', 'london', ['tech-house', 'ukg'], true, 'Groove-first tech house with a UK garage heart. Warehouse Saturdays, every week.'],
  ['jolene-rae', 'Jolene Rae', 'chicago', ['tech-house', 'house'], true, 'Chicago-raised, festival-tested. Jackin’ grooves and vocals you’ll be singing all week.'],
  ['cruz-delgado', 'Cruz Delgado', 'mexico-city', ['tech-house', 'melodic-techno'], true, 'Latin percussion meets rolling tech house. From CDMX rooftops to Tulum jungles.'],
  ['aurora-veil', 'Aurora Veil', 'tulum', ['melodic-techno'], true, 'Sunset-to-sunrise melodic journeys. Every set builds like a film score.'],
  ['kora-nyx', 'Kora Nyx', 'berlin', ['melodic-techno', 'techno'], false, 'Emotional, driving and dark around the edges. Berlin by way of Oslo.'],
  ['selene-arda', 'Selene Arda', 'ibiza', ['melodic-techno', 'house'], true, 'Terrace sunsets on the White Isle: soaring synths and slow-burning builds.'],
  ['marina-sol', 'Marina Sol', 'ibiza', ['house', 'afro-house'], true, 'Ibiza beach-club resident. Warm, melodic and made for golden hour.'],
  ['sister-sundown', 'Sister Sundown', 'chicago', ['house'], false, 'Gospel-tinged house from the South Side. Every set is a sermon.'],
  ['hudson-heat', 'Hudson Heat', 'new-york', ['house', 'hiphop'], true, 'Brooklyn loft parties, block-party rap and everything soulful.'],
  ['amber-lane', 'Amber Lane', 'detroit', ['house', 'techno'], true, 'Motor City soul meets machine funk: warm pads over steel drums.'],
  ['ferro', 'Ferro', 'berlin', ['techno'], false, 'Industrial textures, long blends and four-hour closing sets.'],
  ['nova-noir', 'Nova Noir', 'paris', ['techno', 'melodic-techno'], true, 'Dark, elegant techno for after-hours in the 11th.'],
  ['north-quarter', 'North Quarter', 'manchester', ['techno', 'tech-house'], true, 'Warehouse techno with an acid streak, straight from the Northern Quarter.'],
  ['sahara-drift', 'Sahara Drift', 'nairobi', ['afro-house'], true, 'Organic afro house built from field recordings, strings and hand percussion.'],
  ['eko-groove', 'Eko Groove', 'lagos', ['afro-house', 'afrobeats'], true, 'Beach-club afro house with a Lagos accent. Sunday sessions, every week.'],
  ['mama-tembo', 'Mama Tembo', 'cape-town', ['afro-house', 'deep-house'], true, 'Rooftop resident with a record bag full of deep, percussive grooves.'],
  ['desert-bloom', 'Desert Bloom', 'dubai', ['afro-house', 'melodic-techno'], true, 'Desert-party afro house: ethereal vocals, rolling drums, big skies.'],
  ['umoya-sound', 'Umoya Sound', 'durban', ['amapiano', 'afro-house'], true, 'Marathon Sunday sets that drift from soulful piano into deep log-drum territory.'],
  ['soweto-sessions', 'Soweto Sessions', 'johannesburg', ['amapiano'], true, 'Private-school piano, log drums and vocal chops straight from Soweto.'],
  ['kemi-kuts', 'Kemi Kuts', 'london', ['amapiano', 'afrobeats'], true, 'London’s go-to for amapiano and afrobeats. Mic in hand, crowd in the palm.'],
  ['lagoon-kid', 'Lagoon Kid', 'lagos', ['afrobeats', 'amapiano'], true, 'Island-raised party starter blending street-pop, highlife and piano grooves.'],
  ['costa-azul', 'Costa Azul', 'lisbon', ['deep-house', 'disco'], true, 'Sunset deep house on Lisbon rooftops. Warm keys, cold drinks.'],
  ['velvet-static', 'Velvet Static', 'montreal', ['deep-house', 'disco'], false, 'Late-night deep cuts and disco edits, blended slow and smooth.'],
  ['aegean-sun', 'Aegean Sun', 'mykonos', ['disco', 'house'], true, 'Mykonos beach-bar favourite. Nu-disco, Balearic grooves and sunsets.'],
  ['rio-groove', 'Rio Groove', 'sao-paulo', ['disco', 'house'], true, 'São Paulo boogie: Brazilian disco, samba-house and mirrorball edits.'],
  ['nightbus', 'Nightbus', 'london', ['dnb'], true, 'Late-night rollers and liquid gems, mixed fast and tight on three decks.'],
  ['southern-cross', 'Southern Cross', 'sydney', ['dnb', 'ukg'], true, 'Sydney’s bass ambassador: liquid, jungle and a little garage.'],
  ['brixton-blue', 'Brixton Blue', 'london', ['ukg', 'hiphop'], true, 'Garage classics, two-step and grime, with scratch routines in between.'],
  ['two-step-tia', 'Two Step Tia', 'birmingham', ['ukg'], true, 'Speed garage, 2-step and bassline. Brum’s finest shuffle.'],
  ['capital-kid', 'Capital Kid', 'abuja', ['afrobeats', 'hiphop'], true, 'Abuja party DJ: afrobeats, rap and the hits everyone knows.'],
  ['westside-wren', 'Westside Wren', 'los-angeles', ['hiphop'], true, 'LA club rap and R&B blends, from Crenshaw to the Hollywood Hills.'],
];

// handle, title, dj, genre, minutes, days since release, plays
const MIXES = [
  ['pool-party-heat', 'Pool Party Heat', 'rico-vela', 'tech-house', 62, 2, 412000],
  ['miami-after-dark', 'Miami After Dark', 'rico-vela', 'tech-house', 70, 19, 268000],
  ['warehouse-saturdays', 'Warehouse Saturdays Vol. 3', 'kade-mercer', 'tech-house', 64, 5, 233000],
  ['tech-house-heaters', 'Tech House Heaters', 'jolene-rae', 'tech-house', 58, 9, 301000],
  ['festival-main-stage', 'Festival Main Stage Set', 'jolene-rae', 'tech-house', 75, 31, 377000],
  ['cdmx-rooftop', 'CDMX Rooftop Session', 'cruz-delgado', 'tech-house', 66, 12, 158000],
  ['jungle-sunrise', 'Jungle Sunrise', 'aurora-veil', 'melodic-techno', 90, 3, 356000],
  ['cenote-ceremony', 'Cenote Ceremony', 'aurora-veil', 'melodic-techno', 82, 27, 289000],
  ['northern-lights', 'Northern Lights', 'kora-nyx', 'melodic-techno', 72, 8, 197000],
  ['white-isle-sunset', 'White Isle Sunset', 'selene-arda', 'melodic-techno', 88, 4, 318000],
  ['tulum-full-moon', 'Tulum Full Moon', 'cruz-delgado', 'melodic-techno', 76, 22, 176000],
  ['desert-stars', 'Desert Stars', 'desert-bloom', 'melodic-techno', 80, 15, 141000],
  ['golden-hour-terrace', 'Golden Hour Terrace', 'marina-sol', 'house', 80, 6, 264000],
  ['warehouse-sermon', 'Warehouse Sermon', 'sister-sundown', 'house', 66, 11, 203000],
  ['brooklyn-loft-party', 'Brooklyn Loft Party', 'hudson-heat', 'house', 70, 7, 171000],
  ['motor-city-soul', 'Motor City Soul', 'amber-lane', 'house', 63, 25, 110000],
  ['ibiza-closing-party', 'Ibiza Closing Party', 'selene-arda', 'house', 95, 36, 402000],
  ['concrete-hymns', 'Concrete Hymns', 'ferro', 'techno', 75, 4, 167000],
  ['4am-canal', '4AM Canal', 'ferro', 'techno', 68, 19, 92000],
  ['rive-gauche-after-hours', 'Rive Gauche After Hours', 'nova-noir', 'techno', 77, 9, 126000],
  ['mill-city-acid', 'Mill City Acid', 'north-quarter', 'techno', 66, 14, 84000],
  ['assembly-line', 'Assembly Line', 'amber-lane', 'techno', 60, 41, 71000],
  ['rift-valley-sunrise', 'Rift Valley Sunrise', 'sahara-drift', 'afro-house', 74, 2, 242000],
  ['landmark-sundays', 'Landmark Sundays', 'eko-groove', 'afro-house', 72, 4, 197000],
  ['drums-of-the-coast', 'Drums of the Coast', 'mama-tembo', 'afro-house', 68, 12, 138000],
  ['desert-rituals', 'Desert Rituals', 'desert-bloom', 'afro-house', 78, 8, 221000],
  ['white-isle-afro', 'White Isle Afro', 'marina-sol', 'afro-house', 66, 22, 184000],
  ['sunday-lekker-4', 'Sunday Lekker Sessions Vol. 4', 'umoya-sound', 'amapiano', 62, 3, 284000],
  ['log-drum-theory', 'Log Drum Theory', 'umoya-sound', 'amapiano', 58, 21, 197000],
  ['soweto-private-school', 'Soweto Private School', 'soweto-sessions', 'amapiano', 63, 1, 216000],
  ['piano-in-the-park', 'Piano in the Park', 'kemi-kuts', 'amapiano', 64, 16, 171000],
  ['private-piano-hour', 'Private Piano Hour', 'lagoon-kid', 'amapiano', 60, 9, 121000],
  ['lisbon-rooftop-deep', 'Lisbon Rooftop Deep', 'costa-azul', 'deep-house', 70, 5, 132000],
  ['cape-deep', 'Cape Deep', 'mama-tembo', 'deep-house', 70, 28, 97000],
  ['after-midnight-deep', 'After Midnight Deep', 'velvet-static', 'deep-house', 65, 13, 88000],
  ['last-train-rollers', 'Last Train Rollers', 'nightbus', 'dnb', 58, 1, 145000],
  ['liquid-lanterns', 'Liquid Lanterns', 'nightbus', 'dnb', 64, 23, 121000],
  ['bondi-bass', 'Bondi Bass', 'southern-cross', 'dnb', 60, 10, 98000],
  ['garage-classics-live', 'Garage Classics Live', 'brixton-blue', 'ukg', 55, 6, 176000],
  ['two-step-tuesday', 'Two Step Tuesday', 'two-step-tia', 'ukg', 52, 3, 134000],
  ['speed-garage-special', 'Speed Garage Special', 'kade-mercer', 'ukg', 50, 26, 89000],
  ['mirrorball-mykonos', 'Mirrorball Mykonos', 'aegean-sun', 'disco', 72, 4, 187000],
  ['boogie-brasil', 'Boogie Brasil', 'rio-groove', 'disco', 66, 8, 142000],
  ['disco-lemonade', 'Disco Lemonade', 'velvet-static', 'disco', 48, 18, 78000],
  ['sunset-strings', 'Sunset Strings', 'costa-azul', 'disco', 60, 33, 64000],
  ['island-to-mainland', 'Island to Mainland', 'lagoon-kid', 'afrobeats', 55, 7, 276000],
  ['detty-december-warmup', 'Detty December Warm-Up', 'eko-groove', 'afrobeats', 61, 35, 233000],
  ['london-owambe', 'London Owambe', 'kemi-kuts', 'afrobeats', 58, 2, 188000],
  ['capital-turn-up', 'Capital Turn-Up', 'capital-kid', 'afrobeats', 50, 8, 92000],
  ['sunset-blvd-blends', 'Sunset Blvd Blends', 'westside-wren', 'hiphop', 52, 5, 158000],
  ['rnb-after-hours', 'R&B After Hours', 'westside-wren', 'hiphop', 60, 17, 139000],
  ['block-party-breaks', 'Block Party Breaks', 'hudson-heat', 'hiphop', 48, 30, 88000],
];

const MOODS = {
  'tech-house': 'Rolling basslines, vocal hooks and a groove built for the main stage.',
  house: 'Warm basslines, soulful stabs and a groove that never lets go.',
  'melodic-techno': 'Soaring synths and hypnotic builds, from the first note to the sunrise.',
  'afro-house': 'Rolling percussion, deep chords and a sunrise-ready arc from start to finish.',
  amapiano: 'Log drums, lazy piano chords and a slow-burning build, made for the braai that turns into an all-nighter.',
  techno: 'Driving kicks, hypnotic loops and pressure that builds to the very last track.',
  'deep-house': 'Warm keys, deep subs and golden-hour energy.',
  dnb: 'Fast breaks, heavy subs and rollers that keep the room moving.',
  ukg: 'Two-step swing, bumping subs and silky vocals.',
  disco: 'Funky basslines, sweeping strings and pure mirrorball joy.',
  afrobeats: 'Bouncy drums, sweet guitars and back-to-back party energy.',
  hiphop: 'Club rap, R&B blends and throwbacks, mixed live.',
};

// handle, name, city, favourite genres
const LISTENERS = [
  ['ayo', 'Ayo', 'london', ['afro-house', 'amapiano', 'tech-house', 'afrobeats']],
  ['tolu', 'Tolu', 'london', ['amapiano', 'afrobeats']],
  ['maya', 'Maya', 'london', ['tech-house', 'dnb', 'ukg']],
  ['dele', 'Dele', 'london', ['afro-house', 'house']],
  ['sam', 'Sam', 'manchester', ['techno', 'tech-house']],
  ['chidi', 'Chidi', 'lagos', ['afrobeats', 'afro-house']],
  ['zanele', 'Zanele', 'johannesburg', ['amapiano']],
  ['lena', 'Lena', 'berlin', ['techno', 'melodic-techno']],
  ['marcus', 'Marcus', 'new-york', ['house', 'hiphop']],
  ['sofia', 'Sofía', 'ibiza', ['melodic-techno', 'house', 'afro-house']],
  ['diego', 'Diego', 'miami', ['tech-house', 'house']],
  ['mateo', 'Mateo', 'mexico-city', ['melodic-techno', 'tech-house']],
  ['lucas', 'Lucas', 'sao-paulo', ['disco', 'house']],
  ['chloe', 'Chloe', 'sydney', ['dnb', 'tech-house']],
  ['kwame', 'Kwame', 'accra', ['afrobeats', 'amapiano']],
  ['ines', 'Inès', 'paris', ['techno', 'melodic-techno']],
];

const COMMENTS = [
  'This transition is unreal 🔥', 'Played this at my birthday and everyone lost it', 'Track ID on this one please?',
  'Sunday mood sorted', 'Need this on repeat all week', 'The build into the drop 😮‍💨', 'Proper selection from start to finish',
  'Came for one track, stayed for the whole mix', 'The blend here is so clean', 'Commute soundtrack for the week ✅',
  'Can you drop the tracklist for this bit?', 'Rewound this three times', 'Chef’s kiss on this section',
  'Who else is here after the party?', 'This bassline 🙌', 'Such a vibe', 'Perfect for the gym', 'Absolute scenes when this dropped live',
];
const GENRE_COMMENTS = {
  'tech-house': ['That bassline is filthy 🔊', 'Pool party approved'],
  house: ['Pure house music all night long', 'That vocal!'],
  'melodic-techno': ['Goosebumps at the breakdown', 'Sunrise in audio form ☀️'],
  'afro-house': ['Sunrise energy ☀️', 'Those percussions are spiritual'],
  amapiano: ['Log drum heaven 🥁', 'Piano to the world 🎹'],
  techno: ['Relentless. Love it', '4am in a warehouse, perfect'],
  'deep-house': ['Rooftop vibes all day', 'So smooth'],
  dnb: ['Rollers all day', 'That reese bass 🤯'],
  ukg: ['Garage never dies', 'That shuffle 🕺'],
  disco: ['Mirrorball moment ✨', 'Can’t stop dancing'],
  afrobeats: ['Owambe approved 🇳🇬', 'Aunties would dance to this'],
  hiphop: ['Those blends though', 'Throwback heaven'],
};

const VENUES = ['The Basement', 'Warehouse 9', 'Rooftop 21', 'Unit 4', 'The Yard', 'Lot 22', 'Sunset Deck', 'Pier Sixteen', 'The Engine Room', 'Studio Bar', 'Garden Club', 'Arch 7', 'The Greenhouse', 'Dockside', 'Hall 3', 'Courtyard Social', 'Cala Terrace', 'Beach Club Sol', 'Jungle Clearing', 'Poolside'];

const EVENT_NAMES = {
  'tech-house': ['Pool Party', 'Tech House Takeover', 'Groove Therapy', 'Basement Heat'],
  house: ['Rooftop House Party', 'Jack Your Body', 'House Sessions', 'Terrace Sundays'],
  'melodic-techno': ['Sunset Ceremony', 'Moonrise Sessions', 'Open Air Ritual', 'Stargazer'],
  'afro-house': ['Afro House Sunset', 'Spirit Sessions', 'Sunrise Ritual', 'Drum Circle Day Party'],
  amapiano: ['Amapiano Sundays', 'Log Drum Social', 'Piano Picnic', 'Yano Night'],
  techno: ['Warehouse Rave', 'Basement 4AM', 'Concrete Club Night', 'Industrial Night'],
  'deep-house': ['Deep Sundays', 'Rooftop Deep', 'Lazy Sunday Social', 'Sunset Deep'],
  dnb: ['Jungle Night', 'Rollers Only', 'Bass Pressure', 'Liquid Social'],
  ukg: ['Two Step Tuesday', 'Garage Classics Night', 'Sub Bass Social', 'Shuffle Club'],
  disco: ['Disco Brunch', 'Mirrorball', 'Boogie Nights', 'Roller Disco Social'],
  afrobeats: ['Owambe Night', 'Afrobeats Brunch', 'Detty Friday', 'Jollof & Jams'],
  hiphop: ['Block Party', 'Throwback Thursday', 'R&B Brunch', 'Hip-Hop Karaoke'],
};
const EVENT_BLURBS = [
  'Doors open early, dancing until close. Come early for the warm-up.',
  'A proper night out with a sound system to match. Bring your friends.',
  'Good music, good people, no dress code. Just come ready to move.',
  'Our monthly favourite is back. Last one sold out, so don’t sleep on it.',
];
const PRICES = { UK: ['£', 5, 25], Nigeria: ['₦', 5000, 20000], Ghana: ['GH₵', 50, 200], 'South Africa': ['R', 100, 300], Kenya: ['KSh ', 1000, 3000], Germany: ['€', 10, 25], Netherlands: ['€', 10, 25], France: ['€', 10, 25], Spain: ['€', 20, 60], Portugal: ['€', 10, 30], Greece: ['€', 25, 70], Mexico: ['MX$', 300, 1200], Brazil: ['R$', 60, 250], Australia: ['A$', 20, 60], UAE: ['AED ', 50, 150], USA: ['$', 15, 40], Canada: ['CA$', 15, 40], Japan: ['¥', 2000, 4000] };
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
  for (const h of ['tolu', 'maya', 'dele', 'chidi', 'sam', 'zanele', 'sofia', 'kemi-kuts', 'lagoon-kid', 'umoya-sound', 'eko-groove', 'nightbus', 'soweto-sessions', 'kade-mercer', 'aurora-veil', 'marina-sol', 'rico-vela']) {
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

  const db = { version: 5, createdAt: now, users, mixes, likes, follows, comments, plays, events, rsvps, eventSaves: [], presence: {}, sessions: {} };
  addPastNights(db, now);
  addPromoters(db, now);
  return db;
}

// Past London nights the demo listener went to, each with an official recording posted by its host.
// host, guest, genre, days ago, minutes, plays
const PAST_NIGHTS = [
  ['kemi-kuts', 'lagoon-kid', 'amapiano', 9, 74, 38400],
  ['nightbus', 'nightbus', 'dnb', 16, 62, 21900],
  ['kade-mercer', 'kade-mercer', 'tech-house', 23, 88, 27100],
];

export function addPastNights(db, now) {
  const r = rng('cueup-past-nights');
  const byHandle = Object.fromEntries(db.users.map(u => [u.handle, u]));
  const londoners = db.users.filter(u => !u.dj && u.city === 'london');
  for (const [host, guest, genre, daysAgo, minutes, playCount] of PAST_NIGHTS) {
    const h = byHandle[host];
    if (!h) continue;
    const id = newId();
    const title = pick(r, EVENT_NAMES[genre]);
    const venue = pick(r, VENUES);
    db.events.push({
      id, title, hostId: h.id, lineup: [...new Set([h.id, (byHandle[guest] || h).id])], genre,
      date: new Date(now - daysAgo * DAY).toISOString().slice(0, 10), time: '22:00', venue, city: 'london', ...venueCoords('london', id),
      price: '', link: '', description: pick(r, EVENT_BLURBS), baseGoing: Math.floor(120 + r() * 400), demo: true, past: true, createdAt: now - (daysAgo + 20) * DAY,
    });
    for (const u of londoners) {
      if ((u.demoLogin === 'listener' || r() < 0.5) && !db.rsvps.some(x => x.userId === u.id && x.eventId === id)) db.rsvps.push({ userId: u.id, eventId: id, at: now - (daysAgo + 5) * DAY });
    }
    const g = GENRE_INDEX[genre];
    const mixId = `live-${id}`;
    const bpm = g.bpm + Math.round((rng(mixId)() - 0.5) * 4);
    const { tracks, duration } = makeTracklist(mixId, bpm, minutes);
    db.mixes.push({
      id: mixId, title: `Live at ${title}`, genre, bpm, duration, tracks, djId: h.id, status: 'live', audio: null, cover: null, eventId: id,
      description: `The official recording from ${title} at ${venue}, London. ${MOODS[genre]}`,
      createdAt: now - (daysAgo - 2) * DAY, plays: playCount, baseLikes: Math.floor(playCount * 0.05),
    });
  }
}

// Promoters who run nights and book Cueup DJs. handle, name, city, genres, bio
const PROMOTERS = [
  ['lowlight', 'Lowlight', 'london', ['tech-house', 'house', 'amapiano'], 'Small rooms, big systems. Monthly parties across South London since 2019.'],
  ['night-shift-nyc', 'Night Shift NYC', 'new-york', ['techno', 'house', 'deep-house'], 'Warehouse parties in Brooklyn and Queens. No phones on the dancefloor.'],
  ['eko-after-dark', 'Eko After Dark', 'lagos', ['afrobeats', 'amapiano', 'afro-house'], 'Lagos rooftops and beach sessions, every Friday and Sunday.'],
  ['sunset-social-la', 'Sunset Social', 'los-angeles', ['melodic-techno', 'afro-house', 'disco'], 'Day parties and sunset sessions around Los Angeles.'],
];

// v5: promoter accounts with their own events, saved events, and a few months of history so the admin analytics have something to show.
export function addPromoters(db, now) {
  const r = rng('cueup-promoters');
  db.eventSaves ||= [];
  const djs = db.users.filter(u => u.dj);
  const listeners = db.users.filter(u => !u.dj && !u.promoter);
  for (const [handle, name, city, genres, bio] of PROMOTERS) {
    if (db.users.some(u => u.handle === handle)) continue;
    const p = {
      id: newId(), handle, name, email: `${handle}@demo.cueup.invalid`, salt: crypto.randomBytes(16).toString('hex'), hash: crypto.randomBytes(64).toString('hex'),
      city, genres, demo: true, onboarded: true, emailVerified: true, createdAt: now - Math.floor(60 + r() * 200) * DAY, dj: null,
      promoter: { bio, links: { instagram: '', website: '' }, baseFollowers: Math.floor(800 + r() * 9000) },
    };
    if (handle === 'lowlight') p.demoLogin = 'promoter';
    db.users.push(p);
    for (let i = 0; i < 4; i++) {
      const genre = genres[i % genres.length];
      const pool = djs.filter(d => d.dj.genres.includes(genre));
      const near = pool.filter(d => d.city === city);
      const lineup = [...new Set([pick(r, near.length ? near : pool.length ? pool : djs), pick(r, pool.length ? pool : djs), pick(r, djs)])].slice(0, 2 + Math.floor(r() * 2)).map(d => d.id);
      const id = newId();
      const e = {
        id, title: pick(r, EVENT_NAMES[genre]), hostId: p.id, lineup, genre,
        date: new Date(now + Math.floor(3 + i * 9 + r() * 6) * DAY).toISOString().slice(0, 10), time: pick(r, ['21:00', '22:00', '23:00', '15:00']),
        venue: pick(r, VENUES), city, ...venueCoords(city, id), price: priceFor(city, r), link: 'https://tickets.example.com/' + id, description: pick(r, EVENT_BLURBS),
        baseGoing: Math.floor(60 + r() * 500), views: Math.floor(400 + r() * 4000), demo: true, createdAt: now - Math.floor(2 + r() * 20) * DAY,
      };
      db.events.push(e);
      for (const u of listeners) {
        if (u.city === city && r() < 0.5) db.rsvps.push({ userId: u.id, eventId: id, at: now - Math.floor(r() * 14 * DAY) });
        else if (r() < 0.08) db.eventSaves.push({ userId: u.id, eventId: id, at: now - Math.floor(r() * 14 * DAY) });
      }
    }
  }
  // The staff account used by the "Demo admin" button.
  if (!db.users.some(u => u.demoLogin === 'admin')) {
    db.users.push({ id: newId(), handle: 'cueup-team', name: 'Cueup Team', email: 'team@demo.cueup.invalid', salt: crypto.randomBytes(16).toString('hex'), hash: crypto.randomBytes(64).toString('hex'), city: 'london', genres: [], demo: true, onboarded: true, emailVerified: true, createdAt: now - 160 * DAY, dj: null, demoLogin: 'admin', staff: true });
  }
  // Spread sign-up dates over the last five months, growing towards today.
  for (const u of db.users) if (u.demo && !u.demoHistory) { u.createdAt = now - Math.floor(Math.pow(r(), 1.7) * 150) * DAY - Math.floor(r() * DAY); u.demoHistory = true; }
  // Daily listening for the last 60 days, ramping up.
  const live = db.mixes.filter(m => m.status === 'live');
  if (!db.plays.some(x => x.demoHistory)) {
    for (let d = 60; d >= 1; d--) {
      const n = Math.floor((40 + (60 - d) * 3.2) * (0.8 + r() * 0.4) * ([0, 6].includes(new Date(now - d * DAY).getDay()) ? 1.35 : 1));
      for (let i = 0; i < n; i++) db.plays.push({ userId: pick(r, listeners).id, mixId: pick(r, live).id, at: now - d * DAY + Math.floor(r() * DAY), demoHistory: true });
    }
    db.plays.sort((a, b) => a.at - b.at);
  }
}
