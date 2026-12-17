# Cueup API

The website and the future iOS and Android apps use the same JSON API, so the apps need no new server. This page is for whoever builds those apps.

- **Base URL:** `https://<your domain>/api/v1`. (`/api/...` without `v1` is the same API and is what the website uses. Apps should use `v1` so future breaking changes can live alongside it.)
- **Format:** JSON in and out, except audio and image uploads, which send the raw file bytes.
- **Errors:** a non-2xx status with `{ "error": "Message to show the person" }`. The messages are written to be shown to people as they are.
- **Media:** `audioUrl`, `coverUrl` and `avatar` are paths like `/media/audio/abc.mp3`. Put the site address in front of them. Audio supports HTTP range requests, so seeking and streaming work.
- **Rate limits:** sign-up, log-in, password reset, comments, uploads and reports are limited. Over the limit you get `429` with a message.

## Signing in from an app

Apps use a bearer token instead of the website's cookie.

```http
POST /api/v1/auth/token
Content-Type: application/json

{ "email": "dj@example.com", "password": "…", "device": "iPhone 16" }
```

```json
{ "token": "q3J…", "expiresInDays": 30, "user": { …same as GET /me… } }
```

Send it on every request after that:

```http
Authorization: Bearer q3J…
```

- The token stays valid while it's being used. It expires after 30 days without use. On a `401`, show the log-in screen.
- **Log out:** `DELETE /api/v1/auth/token` with the token. It can't be used again.
- **Sign up from the app:** `POST /api/v1/signup` with `X-Cueup: 1`, plus `name`, `email`, `password`, `city`, `role` (`listener`, `dj` or `promoter`), `invite` (when sign-up is invite-only) and `device`. Including `device` makes the response include a `token`.
- Requests that change something without a bearer token (sign-up, forgot password) need the header `X-Cueup: 1`. With a bearer token it isn't needed.
- New accounts must confirm their email before they can comment, upload, post events or go live. `user.emailVerified` tells you whether they have. `POST /verify/resend` sends the link again. The link opens the website, so they confirm there and the app picks it up on its next `GET /me`.

## Accounts

| Method | Path | What it does |
|---|---|---|
| GET | `/me` | The signed-in user (or `null`), plus `inviteOnly` |
| PATCH | `/me` | Update `name`, `city`, `genres`, `privateGoing`, `dj{…}`, `promoter{…}`; `becomeDj` / `becomePromoter: true` |
| POST | `/me/delete` | Delete the account and everything it posted. Body: `password` |
| POST | `/password/forgot` | Email a reset link. Body: `email`. Always returns OK |
| POST | `/password/change` | Body: `current`, `password` |
| POST | `/verify/resend` | Resend the confirmation email |

`user` includes `isDj`, `isPromoter`, `isAdmin`, `emailVerified`, and lists of IDs for `following`, `liked` (hearted mixes), `going` (events) and `saved` (events).

## Listening

| Method | Path | What it does |
|---|---|---|
| GET | `/home` | Personal home feed (signed in) |
| GET | `/explore` | Trending, new, genres, DJs |
| GET | `/charts` | Top mixes |
| GET | `/genre/:id` | One genre's mixes and DJs |
| GET | `/search?q=` | Mixes, DJs, people and tracks |
| GET | `/mixes/:id` | A mix with tracklist, comments and waveform `peaks` |
| POST | `/mixes/:id/play` | Count a play (call once a play starts) |
| POST / DELETE | `/mixes/:id/like` | Heart or un-heart |
| POST | `/mixes/:id/comments` | Body: `text`, optional `t` (seconds into the mix) |
| DELETE | `/comments/:id` | Your comment, or one on your mix |
| GET | `/library` | Hearted mixes and who you follow |
| POST | `/presence` | What you're listening to now, shown to friends. Body: `mixId` |

## People and friends

| Method | Path | What it does |
|---|---|---|
| GET | `/users/:handle` | Profile: mixes, events, what they're going to |
| POST / DELETE | `/users/:handle/follow` | Follow or unfollow a DJ, promoter or friend |
| GET | `/friends` | Friends and what they're listening to |
| GET | `/suggestions` | DJs and people to follow |
| GET | `/djs?q=` | Look up DJs by name (for lineups) |

## Events

| Method | Path | What it does |
|---|---|---|
| GET | `/events?city=&when=&genre=` | Events near a city. `when` is `week`, `weekend` or `month` |
| GET | `/events/:id` | One event with lineup, who's going and official recordings |
| POST / DELETE | `/events/:id/rsvp` | Going, or not |
| POST / DELETE | `/events/:id/save` | Save for later (private), or un-save |
| GET | `/plans` | `events` you're going to and `saved` events |
| POST | `/events` | Post an event (DJs and promoters). Body: `title`, `date` (YYYY-MM-DD), `time` (HH:MM), `venue`, `city`, `genre`, `price`, `link`, `description`, `lineup` (DJ user IDs) |
| PATCH / DELETE | `/events/:id` | Edit or cancel your event |
| GET | `/promoter` | Promoter dashboard: totals, RSVPs per day, upcoming and past events with going, saved and view counts |

## DJs: uploading mixes

Uploads are resumable, so a dropped connection on a phone doesn't lose progress.

1. `POST /mixes` with `title`, `genre`, `duration` (seconds) and optionally `description`, `tracklist` (lines like `0:00 Artist - Title`) and `eventId` (to make it the official recording of a night they played). The mix starts as a draft.
2. Send the audio in pieces: `PUT /mixes/:id/audio/chunk?offset=<bytes so far>&total=<file size>&name=<file name>` with up to 16 MB of raw bytes per piece. After a dropped connection, `GET /mixes/:id/audio/status` says how many bytes arrived, so you can continue from there.
3. Optional: `PUT /mixes/:id/cover` with a JPEG, PNG or WebP image, and `PATCH /mixes/:id` with `peaks` (200 numbers from 0–255 for the waveform).
4. `POST /mixes/:id/publish`. It goes live once the audio has finished uploading.

`GET /studio` returns the DJ's mixes, stats and events. `GET /studio/nights` lists past events they played that don't have a recording yet.

## Live

`GET /live` lists who's live. Live video goes directly between the DJ's device and viewers (WebRTC). `GET /live/stream` is a server-sent events channel for signalling and chat. The app versions will need the same WebRTC handling as `public/js/live.js`. For large audiences, replace this with a media server such as LiveKit, Mux or Cloudflare Stream.

## Safety

| Method | Path | What it does |
|---|---|---|
| POST | `/reports` | Body: `kind` (`mix`, `comment`, `user`, `event`), `id`, `reason` (`spam`, `abuse`, `sexual`, `impersonation`, `copyright`, `other`), `details` |
| POST | `/copyright` | The public takedown form (doesn't need an account) |

Admin endpoints (`/admin/...`) are for the website's admin dashboard and need an admin account.

## What stays the same for the apps

- **Accounts, passwords, roles and data** are shared, so people use one account on the web and in the apps.
- **The database sits behind this API.** The apps never touch it directly, so moving from the current JSON file to Postgres later won't change anything the apps call.
- **Push notifications** aren't built yet. When the apps exist, add a `POST /devices` endpoint to store each phone's push token, then send from the places that already email people (new follower, event reminders, report outcomes).
