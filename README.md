# Cueup

The home of DJ mixes. Stream full DJ sets, watch DJs live (TikTok-style), follow the DJs you love, and find the parties they’re playing next. DJs upload mixes, go live from their own setup, and post events. Promoters list their nights, book DJs and see who’s coming.

## Run it

Requires Node 20 or newer. There are no dependencies to install.

```sh
cd ~/dj-mix-app
npm start
```

Open http://localhost:3000. Use `PORT=4000 npm start` to change the port.

The log-in and join pages have four demo buttons, handy for showing Cueup to someone:

- **Demo listener**: Ayo from London, with friends, follows and plans already set up.
- **Demo DJ**: Kemi Kuts, opening the Studio.
- **Demo promoter**: Lowlight, a London promoter, opening the promoter dashboard.
- **Demo admin**: the Cueup team account, opening the admin dashboard. This button only appears when the site isn't on https, so a public demo site can't be moderated by strangers. Set `DEMO_ADMIN=1` to force it on.

You can also create real accounts.

`npm run reset` wipes all data and starts again from the demo world.

## Genres

Built for an international club audience: **Tech House, House, Melodic House & Techno, Afro House, Amapiano, Techno, Deep House, Drum & Bass, UK Garage, Disco & Nu-Disco, Afrobeats, Hip-Hop & R&B**. The demo world has 32 fictional DJs playing in those styles across Ibiza, Miami, Tulum, Mexico City, São Paulo, Berlin, London, Lagos, Johannesburg, Sydney, Mykonos and more. Genres live in `public/js/shared.js`, and each one's demo audio style is in `public/js/engine.js`.

## Light and dark mode

Chosen in one place only: **Settings → Appearance** (**Auto**, Dark or Light). The default is **Auto**, which follows the device, so visitors who aren't signed in get their system setting. The choice is saved per browser and applied before the page paints, so there's no flash. Now Playing and live video stay dark in both modes. Colours are tokens at the top of `public/css/app.css`: the dark set on `:root`, the light set on `:root[data-theme="light"]`.

## What’s where

- **Home**: short on purpose, and all about mixes. Pick up where you left off, New from DJs you follow, what’s on near you, and genres.
- **Plans** (when signed in): every upcoming event you said you’re going to, grouped by day, then events you’ve **saved** for later. Saving (the bookmark on an event page) is private; going is visible to friends unless you turn that off.
- **Explore**: **Top DJs this week** (a top 5 per genre, switchable with tabs), then **DJs to follow**, then a row of **music genres** linking to the full **Genres** page (`/genres`: every genre with its description, mix count, typical BPM and that week’s top DJs). After that: trending, fresh drops and hot in your city.
- **Genre pages** open with that genre’s **Top 5 DJs this week**. The chart score for each DJ covers the last 7 days of activity on their mixes in that genre: plays ×2, hearts ×3, comments ×2 and new followers ×4, plus a smaller boost from their mixes’ overall popularity that fades over about a month. ▲/▼ shows movement against the week before, and **New** marks DJs who weren’t in last week’s chart.
- **Live**: a vertical, swipeable feed of DJs streaming right now (↑/↓ on a keyboard). Each one has live chat, hearts (tap Love or double-tap), a viewer count and a follow button. **For you** and **Following** tabs. When a DJ you follow goes live you get an alert, the Live tab shows a red dot, and they appear first in the Live feed.
- **Events**: parties and DJ sets near you, as a **list** (grouped by day) or a **heatmap** (brighter areas have more people going). Filter by city, date and genre. Tap **I’m going** to save one, and add it to your calendar.
- **Friends**: who’s listening right now, where friends are going out, what they’re hearting, and people you might know.
- **Library** (in the menu): hearted mixes, who you follow, and history.
- **Mix pages**: tracklist you can jump around, and timestamped comments that appear on the waveform and pop up in Now Playing.
- **Share cards**: every mix has a **Share card** button that draws promo artwork in two sizes, Story (9:16, for Instagram Stories, Reels and TikTok) and Post (4:5, for the Instagram feed). It shows the artwork, title, DJ, genre and waveform, and can be downloaded or shared straight to an app on a phone. DJs get it as soon as an upload finishes, and from each mix in their Studio.
- **Official recordings**: when uploading or editing a mix, a DJ can mark it as recorded at a past event they hosted or played. It then appears on the event page under **Official recordings**, the mix page shows where it was recorded, and everyone who said they were going sees it on Home under **From nights you were at**. Only an event's host or lineup can post its recording, and only once the night has happened. This is the hook for working with promoters: they post the event, then the official set.

**Uploading a mix** asks a DJ for as little as possible:

- **It starts uploading the moment a file is chosen**, while the DJ fills in details. Files go up in 8 MB pieces, so if the connection drops it waits and carries on from where it stopped. If the tab is closed, the draft's edit page asks for the same file and resumes from the last piece.
- **Only the title and genre are required.** The title comes from the filename and the genre from the last one the DJ published in.
- **Tracklists import from DJ software:** a CUE sheet, Serato history (CSV), Traktor history (NML), a Rekordbox or VirtualDJ export, or a list pasted from somewhere like 1001Tracklists. Lists without timings get evenly spread times and a note to adjust them.
- **The waveform is measured from the real audio** in the browser (WAV read directly, other formats decoded), so no server tools are needed.
- **A starter description** is written from the genre, length, event and tracklist, and stops updating once the DJ edits it.
- **The last cover can be reused** with one tick.
- **Several files at once** each become a draft in the Studio, to finish and publish later.
- Nothing is public until the DJ presses **Publish**. If the upload is still running, the mix goes live the moment it finishes.

Automatic song recognition (AudD, ACRCloud) is a paid service, so it isn't included. The tracklist importer covers most DJs, since their software already records what they played.

**Promoters** pick Promoter when they join (`/join?role=promoter`), or turn it on in Settings. They get:

- a **promoter dashboard** (`/promoter`): going, saved, page views and followers at the top, new RSVPs per day for the last 30 days, and every upcoming and past event with its own going / saved / views numbers, how many joined this week, and a warning when there's no ticket link;
- **Post an event** with a **lineup picker** that searches Cueup DJs. Booked DJs show on the event page and the event appears on their profiles;
- a public page listing their upcoming nights, which people can follow.

DJs can post events too. Either way, DJs on the lineup can post the night's official recording afterwards.

**The admin dashboard** (`/admin`, for the emails in `ADMIN_EMAILS`) has five tabs:

- **Overview**: people, DJs, promoters, live mixes, plays, events and open reports, then charts of sign-ups, plays and RSVPs per day for the last 30 days, and the top mixes, genres and cities. Each chart can be shown as a table.
- **Users**: search and filter by role, confirm someone's email, make or remove a promoter, suspend or restore.
- **Mixes**: search and filter by status, remove or restore.
- **Events**: upcoming or past, edit or delete any event.
- **Reports**: reports and copyright notices (see *Running a private beta*).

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

## Mobile apps later

The website talks to the server only through a JSON API, and iOS and Android apps can use the same one. Nothing needs rebuilding. Apps sign in for a token (`POST /api/v1/auth/token`) and send it as `Authorization: Bearer …`. Everything is documented in [docs/API.md](docs/API.md).

## Running a private beta

Cueup has the basics a small invite-only beta needs:

- **Email confirmation.** New accounts can listen, heart and follow straight away. They can't comment, upload, post events or go live until they click the link in their email. A banner at the top reminds them and has a Resend button.
- **Password reset** at `/forgot`; the link works for an hour. **Change password** and **delete account** are in Settings.
- **Invite-only sign-up.** Set `INVITE_CODES` and the join page asks for a code. You can send links like `/join?invite=FIRSTWAVE` to fill it in.
- **Rate limits** on sign-up, log-in, password reset, comments, uploads and reports.
- **Reporting.** Each mix, comment, profile and event has a flag button. Reports go to `/admin` (shown in the account menu for addresses in `ADMIN_EMAILS`), and admins get an email for each one. From there you can dismiss a report, remove the content, or suspend the account. Suspended accounts are logged out, and their profile and mixes disappear.
- **Copyright takedowns.** `/copyright` has a notice form that doesn't need an account. Use **Remove + strike** on a copyright report to remove the mix and email both sides. Three strikes suspend the DJ.
- **Safer sessions.** Session tokens are stored hashed and expire after 30 days. Cookies are `Secure` when `BASE_URL` is https. The server sends security headers (and HSTS on https).
- **Daily backups** of the database go to `data/backups/`, keeping 14 days. Audio and covers in `data/media/` aren't included; copy that folder somewhere yourself, for example with `rclone` to free cloud storage.
- **An empty start.** With `DEMO=0` there are no demo DJs, mixes or demo log-ins. Visit `/api/health` to check the server is up.

Settings are environment variables. `deploy.env.example` lists them all with notes.

### Try beta mode on your machine

```bash
DEMO=0 DATA_DIR=./beta-data ADMIN_EMAILS=you@example.com INVITE_CODES=TEST npm start
```

Without an email key, the confirmation and reset emails are printed in the terminal, so you can click the links from there.

### Put it online for free

1. **Server:** an Oracle Cloud *Always Free* VM (Ubuntu, Ampere A1) costs nothing and has plenty of disk for audio. If you'd rather not run a server, Render or Fly.io with a persistent disk costs about $5–7 a month.
2. **Domain:** any domain, or a free subdomain from a service like DuckDNS. Point it at the server's IP.
3. **Email:** a free Brevo account (300 emails a day). Verify your sender address, then create an API key.
4. **Run it** (Docker on the VM):
   ```bash
   cp deploy.env.example deploy.env   # fill it in
   docker build -t cueup .
   docker run -d --name cueup --restart unless-stopped -p 127.0.0.1:3000:3000 \
     -v /srv/cueup:/data --env-file deploy.env cueup
   ```
5. **HTTPS:** install Caddy, copy `Caddyfile.example` to `/etc/caddy/Caddyfile` with your domain, and run `sudo systemctl reload caddy`. Caddy gets the certificate on its own.
6. Sign up with your admin email, confirm it, and you'll see **Reports** in the account menu. Then send out invite codes.

To update, `git pull`, rebuild the image, and run `docker rm -f cueup` followed by the same `docker run` command. Your data stays in `/srv/cueup`.

### Keeping everything in your name

Every piece of Cueup should sit in accounts you own, so nobody else can lock you out:

- **Code:** the GitHub repository, on your GitHub account.
- **Server:** the Oracle Cloud (or Render/Fly) account, signed up with your email and card.
- **Database and uploads:** they live on that server in `/srv/cueup` (`db.json`, `backups/` and `media/`). Copying that folder is a complete copy of Cueup's data.
- **Domain:** registered in your name (for example with Cloudflare Registrar or Porkbun, about $10 a year for a .com). Turn on auto-renew.
- **Email:** the Brevo (or Resend) account and its API key.

Keep the passwords in a password manager, and turn on two-factor sign-in for GitHub, the hosting account and the domain registrar.

### What a beta still doesn't cover

- **Music licensing.** The takedown process is the minimum. It isn't a licence. Keep the beta small and invite-only, and ask DJs to upload sets they have the right to share.
- **Live is peer-to-peer.** Each viewer connects directly to the DJ's browser, so it suits a handful of viewers on normal networks. Bigger audiences need a media server (see below).
- **One server.** The database is a JSON file held in memory, which is fine for hundreds of users. Move to Postgres before thousands.

## Before this goes public

This is a working prototype, not production infrastructure. To launch it you'd need:
- **Music licensing.** DJ mixes contain other artists' recordings. Real platforms have licensing deals (for example with PROs and labels) or content ID. Don't host real mixes publicly without that.
- **A real database and file storage** (for example Postgres plus S3 or R2) in place of the JSON file and local folder.
- **A media server for Live.** Direct browser-to-browser streaming is fine for testing and small audiences. For real traffic, route streams through a service like LiveKit, Mux, Cloudflare Stream or Agora, and add a TURN server so viewers on strict networks can connect. You’d also want live moderation (reporting, muting chat, blocking) and recording/replays.
- **Ticketing**, if you want to sell tickets rather than link out to them.
- **A trademark check on the name "Cueup"** before you commit to it.

All DJs, listeners, mixes, venues and comments in the demo are fictional. Booking emails use example.com.
