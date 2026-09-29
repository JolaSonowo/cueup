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

## What’s where

- **Home**: short on purpose. Pick up where you left off, Picked for you, New from DJs you follow, what’s on near you this week, and genres.
- **Explore**: genres, trending, fresh drops, hot in your city, DJs to follow.
- **Events**: parties and DJ sets near you, as a **list** (grouped by day) or a **heatmap** (brighter areas have more people going). Filter by city, date and genre. Tap **I’m going** to save one, and add it to your calendar.
- **Friends**: who’s listening right now, where friends are going out, what they’re hearting, and people you might know.
- **Library** (in the menu): hearted mixes, who you follow, and history.
- **Mix pages**: tracklist you can jump around, and timestamped comments that appear on the waveform and pop up in Now Playing.

DJ features stay out of the way for listeners. The only entry points are a small “Are you a DJ?” strip at the bottom of the landing page (`/join?dj=1`) and **Become a DJ** in Settings. DJs get a **Studio** to upload mixes, post events, and edit their profile (bio, genres, links and an optional booking contact).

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
- "Listening now" uses a heartbeat sent while you play. Demo listeners get a simulated "now playing" so the feature isn't empty.
- Maps use Leaflet with OpenStreetMap tiles (darkened in CSS) and the leaflet.heat plugin, loaded only when a map is shown. OpenStreetMap’s free tiles are fine for testing; switch to a keyed tile provider (MapTiler, Stadia, Mapbox) before launch.

## Before this goes public

This is a working prototype, not production infrastructure. To launch it you'd need:
- **Music licensing.** DJ mixes contain other artists' recordings. Real platforms have licensing deals (for example with PROs and labels) or content ID. Don't host real mixes publicly without that.
- **A real database and file storage** (for example Postgres plus S3 or R2) in place of the JSON file and local folder.
- **Email verification, password reset, reporting and moderation for comments**, and rate limiting.
- **HTTPS**, and the `Secure` flag on the session cookie.
- **Ticketing**, if you want to sell tickets rather than link out to them.
- **A trademark check on the name "Cueup"** before you commit to it.

All DJs, listeners, mixes, venues and comments in the demo are fictional. Booking emails use example.com.
