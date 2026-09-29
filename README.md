# Cueup

A social streaming app for DJ mixes. Listeners follow DJs, heart and comment on mixes, see what friends are playing live, and find DJs and parties near them. DJs upload mixes with tracklists, build a following, list upcoming sets and take bookings.

## Run it

Requires Node 20 or newer. There are no dependencies to install.

```sh
cd ~/dj-mix-app
npm start
```

Open http://localhost:3000. Use `PORT=4000 npm start` to change the port.

On the landing page, **Try the demo** signs you in as a listener, Ayo from London, whose friends and follows are already set up. **See the DJ Studio** signs you in as the DJ Kemi Kuts. You can also create real accounts.

`npm run reset` wipes all data and starts again from the demo world.

## Features

**Listeners**
- Personalised home: Picked for you (genres, hearts, follows, what friends like), New from DJs you follow, Your friends are hearting, Because you like…, Hot in your city, Trending
- Friends listening: see who's playing what right now, with a live indicator
- DJs near you and Parties near you, based on your city (or "Use my location")
- Heart mixes, follow DJs and friends, and post timestamped comments. Comments appear on the waveform and pop up in Now Playing when the mix reaches them.
- Tracklists you can click to jump to a track. Previous/next skip between tracks inside a mix.
- Search across mixes, DJs, people, cities and tracks inside mixes
- Library (hearted, following, history), Continue listening, Up next queue, Mac media keys

**DJs**
- Studio with plays, hearts, followers, comments and latest comments
- Upload mixes (MP3, M4A, WAV, FLAC or OGG, up to 600 MB) with cover art, genre, description and a pasted tracklist (`0:00 Artist - Title` per line)
- Edit or delete mixes
- DJ profile: bio, genres, Instagram/SoundCloud/website links, a "Taking bookings" toggle with a booking email or link, and upcoming sets

**Keyboard:** Space play/pause · ←/→ seek 15s · Shift+←/→ previous/next track · L heart · M mute · F Now Playing · / search · Esc close

## How it's built

```
server/server.js    HTTP server: JSON API, auth, uploads, personalised feed, static files
server/seed.js      the demo world (fictional DJs, listeners, mixes, comments, gigs)
public/index.html   app shell
public/css/app.css  all styling (colour tokens at the top)
public/js/app.js    routing, top bar, global actions (heart, follow, share…)
public/js/views.js  every page
public/js/player.js playback, waveform seeking, queue, Now Playing, presence
public/js/engine.js audio: generated demo mixes plus real file playback
public/js/ui.js     shared templates (cards, waveform, icons)
public/js/shared.js genres, cities, seeded randomness (used by server and browser)
data/               database (db.json) and uploaded audio/covers, created on first run
```

- Accounts use scrypt-hashed passwords and HTTP-only session cookies. Write requests need a custom header, which blocks cross-site form posts.
- Demo mixes have no audio files. The browser generates each one live in its genre's style, following its tracklist. Uploaded mixes play the real file, with seeking.
- "Friends listening" uses a heartbeat sent while you play. Demo listeners get a simulated "now playing" so the feature isn't empty.

## Before this goes public

This is a working prototype, not production infrastructure. To launch it you'd need:
- **Music licensing.** DJ mixes contain other artists' recordings. Real platforms have licensing deals (for example with PROs and labels) or content ID. Don't host real mixes publicly without that.
- **A real database and file storage** (for example Postgres plus S3 or R2) in place of the JSON file and local folder.
- **Email verification, password reset, reporting and moderation for comments**, and rate limiting.
- **HTTPS**, and the `Secure` flag on the session cookie.
- **A trademark check on the name "Cueup"** before you commit to it.

All DJs, listeners, mixes, venues and comments in the demo are fictional. Booking emails use example.com.
