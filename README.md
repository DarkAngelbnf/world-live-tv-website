# World Live TV — Standalone Website.

A complete, original, deployable website: live TV, radio, and webcams from
around the world — **not a Muse artifact, a real codebase you can host
outside Muse**, with all the features, including sign-in and subscriptions.

**No code, branding, or name is copied from famelack.com or any reference
site.** This is Michelle's own clean version, named **World Live TV**.
It **hosts no streams**: it plays public third-party streams and shows
live frames from public catalogs (see "Where the content comes from").

## What it does

- **Explore** — a spinning globe (canvas, drag to spin, tap a country dot)
  plus a searchable country list, with a TV / Radio / Webcams mode switch.
- **Live TV** — channels for the selected country, with category chips and
  search. Geo-blocked and "Not 24/7" channels are badged and sorted behind
  unrestricted ones. Up to 3 stream URLs per channel are tried as fallbacks;
  a failed, offline, or region-limited stream shows a clear error with
  Retry / Try next source, never a silent black screen.
- **Radio** — stations for the selected country, with genre chips, ordered
  by community votes.
- **Webcams** — live **refreshing frames, not continuous video**, from a
  public catalog, with each camera's refresh cadence, last-frame age,
  publisher attribution, and a link to the operator's page. The site says
  this plainly, in the UI.
- **Search** — TV channels in a chosen country + radio stations worldwide.
- **Player** — HLS TV (hls.js, native HLS on Safari) and audio radio, with
  picture-in-picture (Pro) and a Save to favorites button.
- **Sign-in** — email/password accounts (bcrypt-hashed passwords, cookie
  sessions, 30-day stay-signed-in), one-tap guest, sign out, and claiming
  a guest account into an email account (favorites move with it).
  Watching never requires an account. There is no password reset by email
  in this version — the site says so instead of offering a dead link.
- **Favorites** — saved per account, on the server, so they work across
  devices. Free accounts: up to 10. Pro: unlimited.
- **Pro subscription** — $2.99/month or $19.99/year. Pro benefits:
  ad-free, unlimited favorites, multi-device sync, picture-in-picture,
  casting. The streams themselves are always free — Pro charges only for
  app features.
- **Ads** — labelled placeholder banner (top of the page) and an
  interstitial between screens, free users only, **never over a live
  stream**. Pro users see no ads. While the AdMob IDs are placeholders,
  the site contacts no ad server at all.

## Where the content comes from (no streams hosted by this site)

| Mode | Source | How it's used |
|---|---|---|
| Live TV | Public IPTV-org playlists: `https://iptv-org.github.io/iptv/countries/<country-code>.m3u` | Fetched per country by the server, parsed (`#EXTINF`), cached 1 hour; HTTPS `.m3u8` streams only; the browser plays the broadcaster's URL directly |
| Radio | Radio Browser API: `https://de1.api.radio-browser.info/json/stations/...` (`hidebroken=true`, ordered by votes, HTTPS preferred) | Fetched on demand; descriptive User-Agent `WorldLiveTV/1.0 (website)` |
| Webcams | OpenEye public catalog: `https://api.openeye.cam/v1/catalog` | Live refreshing frames via `preview_url`; never presented as video |

Channel logos are not hotlinked (they rot); channels get typographic
monogram tiles.

## Stack — why this one

**Node 18+ / Express + plain static frontend (HTML/CSS/vanilla JS).**
Chosen because it is the simplest stack that is easy to deploy anywhere:
one process, no build step, no framework lock-in, and the server is
needed anyway for sign-in, favorites, and Stripe — a purely static host
could not do those. Dependencies are minimal and documented in
`package.json`: `express`, `bcryptjs`, `cookie-parser`, `stripe`.
The database is a JSON file (`data/db.json`, created on first run,
gitignored) — good enough to go live and test with real users, and
easy to swap for Postgres later (see DEPLOYMENT.md). The globe is
hand-drawn on a `<canvas>` with no map API key; HLS playback uses
hls.js from a CDN with native-HLS fallback.

## Run it locally

1. Install Node 18 or later (`node --version`).
2. Copy this whole `world-live-tv-website` folder to your computer.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Copy the environment template and edit it:
   ```bash
   cp .env.example .env
   ```
   At minimum set `SESSION_SECRET` to a long random string. Everything
   else can stay as placeholders to run in demo mode.
5. Start it:
   ```bash
   npm start
   ```
6. Open <http://localhost:3000>. Create an account (or continue as
   guest), pick a country on the globe, and press Play on a channel.

## Deploy it — primary host: Render

Full step-by-step, including a domain, Stripe live, and a checklist,
is in **DEPLOYMENT.md**. Short version:

1. Push this folder to a GitHub repo (do **not** commit `.env` or
   `data/db.json` — both are gitignored).
2. In Render: **New → Web Service → your repo**. Build command
   `npm install`, start command `npm start`. Use the free tier to test.
3. In Render → **Environment**, add every variable from `.env.example`
   (especially `SESSION_SECRET` and `BASE_URL` = your Render URL).
4. Add a **persistent disk** mounted at `/data` (or accept that the
   JSON database resets when the free service restarts — see
   DEPLOYMENT.md) — or swap the JSON store for Postgres, as described
   there.
5. Open your Render URL, create an account, and test a channel, a
   favorite, and Pro in demo mode.

## Buy / connect a domain

1. Buy a domain from a registrar (e.g. Namecheap, Cloudflare Registrar,
   Google Domains) — e.g. `worldlivetv.example` (pick your own name).
2. In Render → your service → **Settings → Custom Domains → Add**,
   enter the domain and follow Render's DNS instructions (usually a
   CNAME to your `*.onrender.com` address, or A/AAAA records).
3. Wait for DNS to propagate, then set `BASE_URL=https://your-domain`
   in Render's environment variables and redeploy. Render issues the
   HTTPS certificate for you.
4. Update the privacy policy (`public/privacy.html`) with your real
   support email before you tell anyone about the site.

## Stripe: test → live (Pro payments)

**Right now: test/demo only. No live payment can be taken.**

- **Demo mode (default):** leave the `STRIPE_*` values in `.env` as
  placeholders. Checkout says plainly that nothing is charged, and
  "Activate Pro (test)" turns Pro on locally so you can try the
  gating. No card is ever taken.
- **Test mode:** in your Stripe dashboard, switch to test mode,
  copy your test secret/publishable keys and create two test
  products/prices ($2.99/month, $19.99/year), then set
  `STRIPE_SECRET_KEY=sk_test_…`, `STRIPE_PUBLISHABLE_KEY=pk_test_…`,
  `STRIPE_PRICE_MONTHLY=price_…`, `STRIPE_PRICE_YEARLY=price_…`,
  `STRIPE_MODE=test`. Checkout then opens a real Stripe test
  Checkout page — pay with test card `4242 4242 4242 4242`.
  No real money moves.
- **Live mode (only when you are ready):** complete Stripe onboarding
  (business details, tax, bank account), switch the dashboard to
  live, create the same two live products/prices, and set the four
  live keys + `STRIPE_MODE=live`. Add the live webhook endpoint in
  Stripe (`https://your-domain/api/billing/webhook`) and set
  `STRIPE_WEBHOOK_SECRET` to the live signing secret. **Never paste
  a live secret key into chat, email, or a public repo.**
- The server refuses live payments unless `STRIPE_MODE=live` **and**
  the secret key starts with `sk_live_`. The demo-activate endpoint
  is disabled in live mode.

## Ads: placeholders → real AdMob

Until you connect AdMob, the site shows labelled placeholder boxes
and contacts no ad server. To run real ads: create an AdMob account,
create a web app/ad units, and replace the three `ADMOB_*` values in
`.env` with the real IDs — then replace the placeholder banner /
interstitial rendering in `public/app.js` (`updateAds`,
`maybeInterstitial`) with real AdMob web tags. Ads must stay between
screens only, never over a live stream, and Pro users must never see
them — those rules are already in the code.

## What you still need (accounts)

| Account | Why | Cost |
|---|---|---|
| Hosting (Render, primary) | Runs the site 24/7 | Free tier to test; paid plan for a persistent disk / no sleep |
| Domain registrar | Your own domain name | ~$10–15/year |
| Stripe | Take Pro payments | Free to set up; Stripe takes a % of each payment |
| AdMob (optional, for real ads) | Earn from ads | Free to set up; Google takes a % |
| Email (optional) | Support address + password reset later | — |

No Apple Developer or Google Play account is needed for this website.
App Store / Play approval is a separate native-app matter — see the
iOS (`~/workspace/proactivity/world-live-tv-ios/`) and Android
(`~/workspace/proactivity/world-live-tv-android/`) projects.

## Honest limits — read before you tell anyone it's live

- **This codebase has not been deployed live here.** It was built and
  smoke-tested on Linux (see "Verification" below). The first real
  deploy on Render is the real test; small fixes there are normal.
- **No live payments can be taken** until you connect Stripe live
  keys, complete Stripe onboarding (tax + bank), and set
  `STRIPE_MODE=live`. Until then checkout is demo/test only.
- **The JSON database is simple on purpose.** It is fine for testing
  and a small audience, but it resets if a free Render service
  restarts without a persistent disk, and it does not scale to many
  concurrent writers. For a real launch, add a persistent disk or
  move to Postgres (DEPLOYMENT.md explains both).
- **Some community TV streams will be offline or region-limited**,
  and the player says so plainly. Webcams are refreshing frames,
  not video. Radio streams are sometimes plain HTTP, which browsers
  block on an HTTPS site — those stations show an error, not silence.
- **Approval / rights:** this site aggregates public third-party
  streams. It hosts nothing and claims no ownership or affiliation
  with any broadcaster, but that does not guarantee that every
  stream's owner is happy to be listed, and a rights holder can ask
  for a link to be removed. Keep the privacy policy and a contact
  address up to date, and remove links promptly if asked.

## Project layout

```
package.json            Express + bcryptjs + cookie-parser + stripe
server.js               All API routes: countries, TV, radio, webcams,
                        auth, favorites, billing (Stripe test/demo)
public/
  index.html            The whole site (globe, lists, player, account, Pro)
  styles.css            Dark theme
  app.js                Globe, browsing, player (HLS + fallbacks), auth, Pro
  privacy.html          Privacy policy (fill in your support email)
.env.example            Every variable the site needs (no real secrets)
.gitignore              node_modules, .env, data/db.json
data/                   Created at runtime; db.json lives here (gitignored)
README.md               This file
DEPLOYMENT.md           Deploy + domain + Stripe live + go-live checklist
```

## Verification (done on Linux, 2026-12-19)

- `npm install` completed and `node --version` / server start were
  tested on this machine (see DEPLOYMENT.md for the exact result).
- All files listed in "Project layout" exist; `server.js` requires
  cleanly; the health endpoint responds.
- No real credentials anywhere in the code: Stripe and AdMob values
  are placeholders / env vars only (checked by grep for `sk_live`,
  `sk_test_` with real-looking keys, and `ca-app-pub-` with real IDs).
- The live sources were checked directly: the IPTV-org US playlist,
  the Radio Browser API, and the OpenEye catalog all returned data.
