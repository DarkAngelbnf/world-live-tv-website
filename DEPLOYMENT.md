# Deployment — World Live TV website

Primary host: **Render** (Node web service). It is the simplest host for
a stateful Express app with sign-in and Stripe: one service, environment
variables in the dashboard, a free tier to test, and a persistent disk
option for the database. Vercel is **not** recommended as the primary
host — it is built for serverless/static sites and has no persistent
local disk for the JSON database.

## 1. Run it locally first

```bash
node --version   # 18 or later
npm install
cp .env.example .env
# edit .env: set SESSION_SECRET to a long random string
npm start
# open http://localhost:3000
```

Smoke-test: create an account, sign out, sign back in, pick a country,
play a TV channel (try 2–3, some public streams are offline), play a
radio station, open a webcam, save a favorite, open the Go Pro tab and
use "Activate Pro (test)" — the banner should disappear and favorites
should become unlimited.

## 2. Put it on GitHub (do not commit secrets)

```bash
git init
git add .
git status   # .env and data/db.json must NOT appear — both are gitignored
git commit -m "World Live TV website"
# create an empty repo on GitHub, then:
git remote add origin https://github.com/YOUR-USERNAME/world-live-tv-website.git
git push -u origin main
```

## 3. Deploy on Render

**Easiest way — Blueprint (recommended):** the repo includes a `render.yaml`. In Render go to **New → Blueprint → pick your repo**, and Render creates the web service *and* the persistent disk from that file, with `DATA_DIR=/data` already set. You only need to add a `SESSION_SECRET` if you don't want the generated one, and your real Stripe keys later. Then skip to step 5 below to open the URL and smoke-test it.

**Manual way:**
2. **New → Web Service → Build and deploy from a Git repository** →
   pick your repo.
3. Settings: **Runtime: Node**, **Build Command: `npm install`**,
   **Start Command: `npm start`**, region nearest your audience,
   instance type **Free** to test.
4. **Environment → Add Environment Variable** — add every variable
   from `.env.example`:
   - `SESSION_SECRET` — generate a fresh long random string (do not
     reuse the local one).
   - `BASE_URL` — your Render URL for now, e.g.
     `https://world-live-tv-xxxx.onrender.com` (update it when you add
     a domain).
   - Leave the `STRIPE_*` and `ADMOB_*` values as placeholders until
     you are ready (demo mode — nothing is charged).
5. **Create Web Service** and wait for the deploy. Open the URL and
   repeat the local smoke test.
6. Free-tier note: free Render services sleep after inactivity and
   take ~30–60 seconds to wake on the first visit. A paid instance
   ($7/month at the time of writing — check Render's pricing) stays
   awake.

## 4. The database: persistent disk (important)

The app stores accounts, sessions, and favorites in `data/db.json`.
On Render's free tier that file lives on the service's ephemeral
disk — **it resets when the service restarts or redeploys**, and
everyone's accounts would be lost.

Options, in order of simplicity:
- **A. Persistent disk (recommended for launch):** Render → your service → **Disks → Add Disk**, mount path `/data`, size 1 GB. Then set the env var `DATA_DIR=/data` — the server reads it directly (`server.js` uses `process.env.DATA_DIR`, falling back to the project's `data/` folder), so accounts, sessions and favorites survive restarts and redeploys. If you deploy from the included `render.yaml` Blueprint, the disk and `DATA_DIR=/data` are already set up for you.
- **B. Postgres (best for a real launch):** create a Render
  PostgreSQL database, then replace the JSON store in `server.js`
  (`loadDb` / `saveDb` / `db.users` / `db.sessions` / `db.favorites`)
  with a `pg` client and three small tables (`users`, `sessions`,
  `favorites`). The API routes do not need to change — only the
  storage layer does. This is the right move before you have many
  users, and it survives restarts and redeploys.
- **C. Accept the reset (testing only):** fine while you are the
  only user, but do not invite the public until A or B is done.

## 5. Connect a domain

1. Buy a domain (Namecheap, Cloudflare Registrar, or similar).
2. Render → your service → **Settings → Custom Domains → Add**,
   enter the domain, and follow the DNS instructions (usually a
   CNAME pointing at your `*.onrender.com` address).
3. Set `BASE_URL=https://your-domain` in Render's environment
   variables and redeploy. Render issues the HTTPS certificate.
4. Update `public/privacy.html` with your real support email.

## 6. Stripe: test, then live

### Test mode
1. Stripe dashboard → switch to **Test mode** → Developers → API keys.
2. Products → create **Pro Monthly** ($2.99/month, recurring) and
   **Pro Yearly** ($19.99/year, recurring); copy their price IDs
   (`price_…`).
3. In Render env vars: `STRIPE_SECRET_KEY=sk_test_…`,
   `STRIPE_PUBLISHABLE_KEY=pk_test_…`,
   `STRIPE_PRICE_MONTHLY=price_…`, `STRIPE_PRICE_YEARLY=price_…`,
   `STRIPE_MODE=test`. Redeploy.
4. Test checkout with card `4242 4242 4242 4242`, any future date,
   any CVC. No real money moves. Check the account becomes Pro.

### Live mode — only when ready
1. Complete Stripe onboarding: business details, tax info, bank
   account for payouts. Stripe will not pay you until this is done.
2. Switch the Stripe dashboard to **Live mode** and create the same
   two live products/prices.
3. In Stripe → Developers → Webhooks → **Add endpoint**:
   `https://your-domain/api/billing/webhook`, listen for
   `checkout.session.completed` and `customer.subscription.deleted`.
   Copy the signing secret (`whsec_…`).
4. In Render env vars, replace the four test keys with the live ones
   and set `STRIPE_MODE=live` and `STRIPE_WEBHOOK_SECRET=whsec_…`.
   Redeploy and make one real test purchase yourself, then refund it.
5. **Never paste a live secret key into chat, email, or a public repo.**

## 7. Real ads (optional)

1. AdMob account → create a web app → create banner + interstitial
   ad units.
2. Replace the three `ADMOB_*` env vars with the real IDs.
3. Replace the placeholder rendering in `public/app.js`
   (`updateAds`, `maybeInterstitial`) with real AdMob web tags.
4. Keep the rules: ads between screens only, never over a live
   stream, Pro users never see ads. Update `public/privacy.html`
   to describe AdMob data collection.

## 8. Go-live checklist

- [ ] Local smoke test passes (section 1)
- [ ] Deployed on Render and the public URL loads
- [ ] `SESSION_SECRET` is a fresh random value in Render (not the local one)
- [ ] `BASE_URL` matches the real URL / domain
- [ ] Database persistence solved (disk or Postgres — section 4)
- [ ] Domain connected + HTTPS works
- [ ] Privacy policy has your real support email
- [ ] Stripe: test mode verified; live mode only when onboarding is complete
- [ ] AdMob: placeholders still in place, or real IDs + privacy updated
- [ ] Try the site on a phone (globe, player, sign-in, Pro tab)
- [ ] Tell a friend to try it and report anything that breaks

## Accounts still needed

- Render (hosting) — free to start
- Domain registrar — ~$10–15/year
- Stripe — free to set up; fees per payment; tax + bank required for payouts
- AdMob — only if you want real ads
- GitHub — free, to hold the code and deploy from
