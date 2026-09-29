# Cueup

The home of DJ mixes. Stream full DJ sets, watch DJs live (TikTok-style), follow the DJs you love, and find the parties they’re playing next. DJs upload mixes, go live from their own setup, and post events.

## Run it

Requires Node 20 or newer. There are no dependencies to install.

```sh
cd ~/dj-mix-app
npm start
```

Open http://localhost:3000. Use `PORT=4000 npm start` to change the port.

On the landing page, **Try the demo** signs you in as a listener, Ayo from London, whose friends and follows are already set up. **See the DJ Studio** signs you in as the DJ Kemi Kuts. You can also create real accounts.

`npm run reset` wipes all data and starts again from the demo world.

## Genres

Built for an international club audience: **Tech House, House, Melodic House & Techno, Afro House, Amapiano, Techno, Deep House, Drum & Bass, UK Garage, Disco & Nu-Disco, Afrobeats, Hip-Hop & R&B**. The demo world has 32 fictional DJs playing in those styles across Ibiza, Miami, Tulum, Mexico City, São Paulo, Berlin, London, Lagos, Johannesburg, Sydney, Mykonos and more. Genres live in `public/js/shared.js`, and each one's demo audio style is in `public/js/engine.js`.

## Light and dark mode

Chosen in one place only: **Settings → Appearance** (**Auto**, Dark or Light). The default is **Auto**, which follows the device, so visitors who aren't signed in get their system setting. The choice is saved per browser and applied before the page paints, so there's no flash. Now Playing and live video stay dark in both modes. Colours are tokens at the top of `public/css/app.css`: the dark set on `:root`, the light set on `:root[data-theme="light"]`.

## What’s where

- **Home**: short on purpose. **Your plans** (the next events you said you’re going to, only when you have some), pick up where you left off, Picked for you, New from DJs you follow, what’s on near you, and genres.
- **Explore**: **Top DJs this week** (a top 5 per genre, switchable with tabs), then **DJs to follow**, then a row of **music genres** linking to the full **Genres** page (`/genres`: every genre with its description, mix count, typical BPM and that week’s top DJs). After that: trending, fresh drops and hot in your city.
- **Genre pages** open with that genre’s **Top 5 DJs this week**. The chart score for each DJ covers the last 7 days of activity on their mixes in that genre: plays ×2, hearts ×3, comments ×2 and new followers ×4, plus a smaller boost from their mixes’ overall popularity that fades over about a month. ▲/▼ shows movement against the week before, and **New** marks DJs who weren’t in last week’s chart.
- **Live**: a vertical, swipeable feed of DJs streaming right now (↑/↓ on a keyboard). Each one has live chat, hearts (tap Love or double-tap), a viewer count and a follow button. **For you** and **Following** tabs. When a DJ you follow goes live you get an alert, the Live tab shows a red dot, and they appear first in the Live feed.
- **Events**: parties and DJ sets near you, as a **list** (grouped by day) or a **heatmap** (brighter areas have more people going). Filter by city, date and genre. Tap **I’m going** to save one, and add it to your calendar.
- **Friends**: who’s listening right now, where friends are going out, what they’re hearting, and people you might know.
- **Library** (in the menu): hearted mixes, who you follow, and history.
- **Mix pages**: tracklist you can jump around, and timestamped comments that appear on the waveform and pop up in Now Playing.

DJ features stay out of the way for listeners. The only entry points are a small “Are you a DJ?” strip at the bottom of the landing page (`/join?dj=1`) and **Become a DJ** in Settings. DJs get a **Studio** to upload mixes, **go live**, post events, and edit their profile (bio, genres, links and an optional booking contact).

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
- **Live streaming** is real: the DJ’s browser captures camera and audio. They can pick their mixer or audio interface, and echo cancelling, noise suppression and auto gain are turned off so the music isn’t mangled. It streams to each viewer over WebRTC, with the server relaying signalling, chat and hearts over Server-Sent Events. Demo DJs are simulated: one of their mixes plays from a shared start time, so everyone hears the same moment, with some simulated crowd chat.
- Maps use Leaflet with OpenStreetMap tiles (darkened in CSS) and the leaflet.heat plugin, loaded only when a map is shown. OpenStreetMap’s free tiles are fine for testing; switch to a keyed tile provider (MapTiler, Stadia, Mapbox) before launch.

## Cities & privacy

- **Cities** are chosen with a type-to-search box instead of a long list. Typing “nash” suggests Nashville, “sao” finds São Paulo, and “mexico” lists every Mexican city. It covers 135 major cities, and “Use my location” picks the nearest one.
- **Private plans:** **Settings → Privacy → Keep the events I’m going to private**. Friends then won’t see you among the people going to an event, on your profile, or on their Friends page. You still count towards the total, and you still see your own plans.

## Company & legal pages

The site-wide footer has © year, “All rights reserved”, a trademark line, and links to **About, Contact, Terms of Service, Privacy Policy, Cookie Policy and Copyright & takedowns**. The legal pages are plain-language **templates**, marked as such on the page. A lawyer needs to complete them (company name, address, governing law) before launch. The contact emails use the placeholder domain `cueup.example`. The logo uses ™, which you can use before registering; ® is only allowed once the trademark is registered.

## Before this goes public

This is a working prototype, not production infrastructure. To launch it you'd need:
- **Music licensing.** DJ mixes contain other artists' recordings. Real platforms have licensing deals (for example with PROs and labels) or content ID. Don't host real mixes publicly without that.
- **A real database and file storage** (for example Postgres plus S3 or R2) in place of the JSON file and local folder.
- **Email verification, password reset, reporting and moderation for comments**, and rate limiting.
- **HTTPS**, and the `Secure` flag on the session cookie.
- **A media server for Live.** Direct browser-to-browser streaming is fine for testing and small audiences. For real traffic, route streams through a service like LiveKit, Mux, Cloudflare Stream or Agora, and add a TURN server so viewers on strict networks can connect. You’d also want live moderation (reporting, muting chat, blocking) and recording/replays.
- **Ticketing**, if you want to sell tickets rather than link out to them.
- **A trademark check on the name "Cueup"** before you commit to it.

All DJs, listeners, mixes, venues and comments in the demo are fictional. Booking emails use example.com.
