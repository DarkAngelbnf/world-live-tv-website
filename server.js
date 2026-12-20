/**
 * World Live TV — standalone website server.
 *
 * Original code, named World Live TV. No code, branding or name copied from
 * any reference site. It HOSTS NO STREAMS: it plays public third-party
 * streams (IPTV-org, Radio Browser, OpenEye) in the visitor's browser.
 *
 * Stack: Node 18+ / Express, JSON-file database (data/db.json), bcryptjs
 * password hashing, cookie sessions, Stripe in TEST MODE only by default.
 * See README.md for the full honest status and deployment steps.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-change-me-in-production';
const STRIPE_MODE = (process.env.STRIPE_MODE || 'test').toLowerCase();
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_PUBLISHABLE_KEY = process.env.STRIPE_PUBLISHABLE_KEY || '';
const STRIPE_PRICE_MONTHLY = process.env.STRIPE_PRICE_MONTHLY || '';
const STRIPE_PRICE_YEARLY = process.env.STRIPE_PRICE_YEARLY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const ADMOB = {
  appId: process.env.ADMOB_APP_ID || 'ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY',
  bannerUnitId: process.env.ADMOB_BANNER_UNIT_ID || 'ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ',
  interstitialUnitId: process.env.ADMOB_INTERSTITIAL_UNIT_ID || 'ca-app-pub-XXXXXXXXXXXXXXXX/WWWWWWWWWW',
};
const RADIO_HOST = process.env.RADIO_BROWSER_HOST || 'https://de1.api.radio-browser.info';
const OPENEYE_URL = process.env.OPENEYE_CATALOG_URL || 'https://api.openeye.cam/v1/catalog';

const stripeConfigured = Boolean(STRIPE_SECRET_KEY && STRIPE_SECRET_KEY.startsWith('sk_test_') && STRIPE_PRICE_MONTHLY.startsWith('price_') && STRIPE_PRICE_YEARLY.startsWith('price_'));
const stripeLive = STRIPE_MODE === 'live' && STRIPE_SECRET_KEY.startsWith('sk_live_');
// Safety net: never take a real payment unless STRIPE_MODE=live AND a live key is set.
const stripe = stripeConfigured ? require('stripe')(STRIPE_SECRET_KEY) : null;

const FREE_FAVORITE_LIMIT = 10;
const PLANS = {
  monthly: { id: 'monthly', name: 'Pro Monthly', price: 2.99, currency: 'USD', interval: 'month', stripePrice: STRIPE_PRICE_MONTHLY },
  yearly: { id: 'yearly', name: 'Pro Yearly', price: 19.99, currency: 'USD', interval: 'year', stripePrice: STRIPE_PRICE_YEARLY },
};
const PRO_BENEFITS = ['Ad-free', 'Unlimited favorites', 'Multi-device sync', 'Picture-in-picture', 'Casting (AirPlay / Chromecast)'];

// ---------------------------------------------------------------- countries
const COUNTRIES = [
  { code: 'US', name: 'United States', lat: 39.8, lon: -98.6 }, { code: 'GB', name: 'United Kingdom', lat: 54.0, lon: -2.0 },
  { code: 'CA', name: 'Canada', lat: 56.1, lon: -106.3 }, { code: 'AU', name: 'Australia', lat: -25.3, lon: 133.8 },
  { code: 'DE', name: 'Germany', lat: 51.2, lon: 10.4 }, { code: 'FR', name: 'France', lat: 46.6, lon: 2.4 },
  { code: 'IT', name: 'Italy', lat: 41.9, lon: 12.6 }, { code: 'ES', name: 'Spain', lat: 40.2, lon: -3.7 },
  { code: 'NL', name: 'Netherlands', lat: 52.2, lon: 5.3 }, { code: 'BE', name: 'Belgium', lat: 50.5, lon: 4.5 },
  { code: 'CH', name: 'Switzerland', lat: 46.8, lon: 8.2 }, { code: 'AT', name: 'Austria', lat: 47.6, lon: 14.1 },
  { code: 'SE', name: 'Sweden', lat: 62.0, lon: 15.0 }, { code: 'NO', name: 'Norway', lat: 64.5, lon: 11.5 },
  { code: 'DK', name: 'Denmark', lat: 56.3, lon: 10.0 }, { code: 'FI', name: 'Finland', lat: 64.0, lon: 26.0 },
  { code: 'PL', name: 'Poland', lat: 52.0, lon: 19.0 }, { code: 'CZ', name: 'Czechia', lat: 49.8, lon: 15.5 },
  { code: 'PT', name: 'Portugal', lat: 39.6, lon: -8.0 }, { code: 'GR', name: 'Greece', lat: 39.1, lon: 22.0 },
  { code: 'TR', name: 'Türkiye', lat: 38.9, lon: 35.2 }, { code: 'IL', name: 'Israel', lat: 31.0, lon: 34.8 },
  { code: 'IN', name: 'India', lat: 21.1, lon: 78.7 }, { code: 'JP', name: 'Japan', lat: 36.2, lon: 138.3 },
  { code: 'KR', name: 'South Korea', lat: 36.4, lon: 127.9 }, { code: 'CN', name: 'China', lat: 35.9, lon: 104.2 },
  { code: 'TW', name: 'Taiwan', lat: 23.7, lon: 121.0 }, { code: 'TH', name: 'Thailand', lat: 15.9, lon: 101.0 },
  { code: 'VN', name: 'Vietnam', lat: 14.1, lon: 108.3 }, { code: 'ID', name: 'Indonesia', lat: -2.5, lon: 118.0 },
  { code: 'PH', name: 'Philippines', lat: 12.9, lon: 121.8 }, { code: 'NZ', name: 'New Zealand', lat: -41.8, lon: 172.8 },
  { code: 'ZA', name: 'South Africa', lat: -29.0, lon: 24.0 }, { code: 'NG', name: 'Nigeria', lat: 9.1, lon: 8.7 },
  { code: 'EG', name: 'Egypt', lat: 26.8, lon: 30.8 }, { code: 'MX', name: 'Mexico', lat: 23.6, lon: -102.5 },
  { code: 'BR', name: 'Brazil', lat: -14.2, lon: -51.9 }, { code: 'AR', name: 'Argentina', lat: -38.4, lon: -63.6 },
  { code: 'CL', name: 'Chile', lat: -35.7, lon: -71.0 }, { code: 'CO', name: 'Colombia', lat: 4.6, lon: -74.1 },
  { code: 'UA', name: 'Ukraine', lat: 48.4, lon: 31.2 }, { code: 'RO', name: 'Romania', lat: 45.9, lon: 24.9 },
  { code: 'HU', name: 'Hungary', lat: 47.2, lon: 19.5 }, { code: 'IE', name: 'Ireland', lat: 53.4, lon: -8.2 },
  { code: 'IS', name: 'Iceland', lat: 65.0, lon: -18.7 }, { code: 'RU', name: 'Russia', lat: 61.5, lon: 90.0 },
];

// ------------------------------------------------------------------- database
// SnapDeploy (and some other hosts) run the app as a restricted user that
// cannot create a `data` folder inside the app folder, which used to crash
// startup with `EACCES: permission denied, mkdir 'data'`. If the configured
// folder cannot be created, fall back to the OS temp dir instead of crashing.
// Accounts still reset when the container restarts — same trade-off as the
// /tmp DATA_DIR workaround, but now it happens automatically.
let DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
} catch (err) {
  const fallback = path.join(os.tmpdir(), 'world-live-tv-data');
  console.warn(`[world-live-tv] Cannot use DATA_DIR=${DATA_DIR} (${err.code || err.message}); falling back to ${fallback}`);
  DATA_DIR = fallback;
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.join(DATA_DIR, 'db.json');
function loadDb() {
  try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); }
  catch { return { users: [], sessions: {}, favorites: {} }; }
}
function saveDb(db) { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }
let db = loadDb();
function hashToken(token) { return crypto.createHash('sha256').update(token + SESSION_SECRET).digest('hex'); }
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[hashToken(token)] = { userId, createdAt: Date.now(), expiresAt: Date.now() + 30 * 24 * 3600 * 1000 };
  saveDb(db); return token;
}
function userFromReq(req) {
  const token = req.cookies && req.cookies.wltv_session;
  if (!token) return null;
  const s = db.sessions[hashToken(token)];
  if (!s || s.expiresAt < Date.now()) return null;
  return db.users.find(u => u.id === s.userId) || null;
}
function publicUser(u) { return u ? { id: u.id, email: u.email, isGuest: !!u.isGuest, isPro: !!u.isPro, proPlan: u.proPlan || null, proSince: u.proSince || null } : null; }
function isPro(u) { return !!u && !!u.isPro; }

// ------------------------------------------------------------------- helpers
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
// Michelle's GitHub upload put index.html/app.js/styles.css at the repo ROOT,
// not inside a public/ folder, so express.static('public') found nothing and
// every page fell through to a 500 error. Serve from public/ when it exists,
// otherwise serve from the repo root itself.
const STATIC_DIR = fs.existsSync(path.join(__dirname, 'public', 'index.html'))
  ? path.join(__dirname, 'public')
  : __dirname;
app.use(express.static(STATIC_DIR, { maxAge: '1h' }));
function sendJson(res, code, obj) { res.status(code).json(obj); }
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// M3U parsing: group channels by #EXTINF name, collect up to 3 HTTPS .m3u8 URLs.
function parseM3u(text) {
  const lines = text.split(/\r?\n/);
  const byName = new Map();
  let pending = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('#EXTINF:')) {
      const name = (line.split(',').slice(1).join(',') || '').trim();
      const group = (line.match(/group-title="([^"]*)"/) || [])[1] || 'General';
      const logo = (line.match(/tvg-logo="([^"]*)"/) || [])[1] || '';
      const geo = /geo-blocked/i.test(line) || /\[Geo-blocked\]/.test(name);
      const not247 = /not 24\/7/i.test(name);
      pending = { name: name.replace(/\s*\[Geo-blocked\]/i, '').trim(), group, logo, geoBlocked: geo, not247, urls: [] };
    } else if (pending && line && !line.startsWith('#')) {
      if (/^https?:\/\/.+\.m3u8(\?.*)?$/i.test(line)) {
        const key = pending.name.toLowerCase();
        if (!byName.has(key)) byName.set(key, pending);
        const ch = byName.get(key);
        if (!ch.urls.includes(line) && ch.urls.length < 3) ch.urls.push(line);
      }
      pending = null;
    }
  }
  return [...byName.values()].filter(c => c.urls.length && c.name)
    .sort((a, b) => (a.geoBlocked - b.geoBlocked) || (a.not247 - b.not247) || a.name.localeCompare(b.name));
}
const tvCache = new Map(); // code -> { at, channels }
async function fetchTv(code) {
  const now = Date.now();
  const hit = tvCache.get(code);
  if (hit && now - hit.at < 3600 * 1000) return hit.channels;
  const url = `https://iptv-org.github.io/iptv/countries/${code.toLowerCase()}.m3u`;
  const r = await fetch(url, { headers: { 'User-Agent': 'WorldLiveTV/1.0 (website)' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`IPTV-org returned ${r.status}`);
  const channels = parseM3u(await r.text());
  tvCache.set(code, { at: now, channels });
  return channels;
}
async function fetchRadioByCountry(code, limit = 60) {
  const url = `${RADIO_HOST}/json/stations/bycountrycodeexact/${code}?hidebroken=true&order=votes&reverse=true&limit=${limit}`;
  const r = await fetch(url, { headers: { 'User-Agent': 'WorldLiveTV/1.0 (website)' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Radio Browser returned ${r.status}`);
  const list = await r.json();
  return (Array.isArray(list) ? list : []).map(s => ({
    id: s.stationuuid, name: s.name, url: s.url_resolved || s.url, homepage: s.homepage || '',
    tags: s.tags || '', language: s.language || '', votes: s.votes || 0, country: s.country || '',
  })).filter(s => s.url);
}

// ------------------------------------------------------------------ public API
app.get('/api/health', (req, res) => sendJson(res, 200, { ok: true, stripeMode: STRIPE_MODE, stripeConfigured, stripeLive, adsConfigured: !ADMOB.appId.includes('XXXX'), now: new Date().toISOString() }));
app.get('/api/countries', (req, res) => sendJson(res, 200, { countries: COUNTRIES }));
app.get('/api/config', (req, res) => {
  const u = userFromReq(req);
  sendJson(res, 200, { plans: Object.values(PLANS).map(p => ({ id: p.id, name: p.name, price: p.price, currency: p.currency, interval: p.interval, benefits: PRO_BENEFITS })), freeFavoriteLimit: FREE_FAVORITE_LIMIT, stripeMode: STRIPE_MODE, stripeConfigured, adsPlaceholder: ADMOB.appId.includes('XXXX'), adMob: ADMOB, user: publicUser(u) });
});
app.get('/api/tv/:code', asyncHandler(async (req, res) => {
  const code = (req.params.code || '').toUpperCase();
  if (!COUNTRIES.some(c => c.code === code)) return sendJson(res, 400, { error: 'Unknown country code' });
  try { const channels = await fetchTv(code); sendJson(res, 200, { country: code, count: channels.length, channels: channels.slice(0, 600) }); }
  catch (e) { sendJson(res, 502, { error: 'Could not load that country’s TV list right now. The public IPTV-org list may be down or unreachable — try again, or pick another country.', detail: String(e.message) }); }
}));
app.get('/api/radio', asyncHandler(async (req, res) => {
  const code = String(req.query.country || 'US').toUpperCase();
  try { sendJson(res, 200, { country: code, stations: await fetchRadioByCountry(code) }); }
  catch (e) { sendJson(res, 502, { error: 'Could not load radio stations right now.', detail: String(e.message) }); }
}));
app.get('/api/radio/search', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return sendJson(res, 400, { error: 'Search needs at least 2 characters' });
  const url = `${RADIO_HOST}/json/stations/search?name=${encodeURIComponent(q)}&hidebroken=true&order=votes&reverse=true&limit=40`;
  try { const r = await fetch(url, { headers: { 'User-Agent': 'WorldLiveTV/1.0 (website)' }, signal: AbortSignal.timeout(15000) }); const list = await r.json();
    sendJson(res, 200, { stations: (Array.isArray(list) ? list : []).map(s => ({ id: s.stationuuid, name: s.name, url: s.url_resolved || s.url, tags: s.tags || '', country: s.country || '', votes: s.votes || 0 })).filter(s => s.url) }); }
  catch (e) { sendJson(res, 502, { error: 'Radio search failed.', detail: String(e.message) }); }
}));
app.get('/api/webcams', asyncHandler(async (req, res) => {
  // OpenEye catalog: live REFRESHING FRAMES, not continuous video. Say so in the UI.
  const country = String(req.query.country || '').toUpperCase();
  const limit = Math.min(48, Math.max(1, parseInt(req.query.limit || '24', 10) || 24));
  const url = `${OPENEYE_URL}?limit=${limit}${country ? `&country_code=${country}` : ''}`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'WorldLiveTV/1.0 (website)' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`OpenEye returned ${r.status}`);
    const data = await r.json(); const items = Array.isArray(data.items) ? data.items : [];
    sendJson(res, 200, { note: 'Webcams are live refreshing frames, not continuous video.', count: items.length, webcams: items.filter(i => i.preview_url).map(i => ({ id: i.id, title: i.title || 'Live webcam', category: i.category || 'webcam', country: i.country_code || '', lat: i.lat, lon: i.lon, previewUrl: i.preview_url, attribution: i.attribution_name || '', attributionUrl: i.attribution_url || '', capturedAt: i.preview_captured_at || null, lastFrameAgeS: i.last_frame_age_s ?? null, refreshIntervalS: i.snapshot_interval_s || i.frame_interval_s || 60 })) });
  } catch (e) { sendJson(res, 502, { error: 'Could not load webcams right now.', detail: String(e.message), webcams: [] }); }
}));

// ------------------------------------------------------------------------ auth
app.post('/api/auth/signup', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { error: 'Enter a valid email address.' });
  if (!password || password.length < 8) return sendJson(res, 400, { error: 'Password must be at least 8 characters.' });
  if (db.users.some(u => u.email && u.email.toLowerCase() === email.toLowerCase())) return sendJson(res, 409, { error: 'An account with that email already exists. Try signing in.' });
  const user = { id: crypto.randomUUID(), email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 10), isGuest: false, isPro: false, proPlan: null, proSince: null, createdAt: Date.now() };
  db.users.push(user); const token = newSession(user.id);
  res.cookie('wltv_session', token, { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000, path: '/' });
  sendJson(res, 200, { user: publicUser(user) });
}));
app.post('/api/auth/signin', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const user = db.users.find(u => u.email && u.email.toLowerCase() === String(email || '').toLowerCase());
  if (!user || !user.passwordHash || !(await bcrypt.compare(String(password || ''), user.passwordHash))) return sendJson(res, 401, { error: 'Email or password is incorrect.' });
  const token = newSession(user.id);
  res.cookie('wltv_session', token, { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000, path: '/' });
  sendJson(res, 200, { user: publicUser(user) });
}));
app.post('/api/auth/guest', (req, res) => {
  const user = { id: crypto.randomUUID(), email: null, passwordHash: null, isGuest: true, isPro: false, proPlan: null, proSince: null, createdAt: Date.now() };
  db.users.push(user); const token = newSession(user.id);
  res.cookie('wltv_session', token, { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000, path: '/' });
  sendJson(res, 200, { user: publicUser(user) });
});
app.post('/api/auth/claim', asyncHandler(async (req, res) => {
  // Turn a guest account into an email account; favorites move with it.
  const user = userFromReq(req);
  if (!user || !user.isGuest) return sendJson(res, 400, { error: 'Only a guest account can be claimed.' });
  const { email, password } = req.body || {};
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { error: 'Enter a valid email address.' });
  if (!password || password.length < 8) return sendJson(res, 400, { error: 'Password must be at least 8 characters.' });
  if (db.users.some(u => u.email && u.email.toLowerCase() === email.toLowerCase())) return sendJson(res, 409, { error: 'An account with that email already exists.' });
  user.email = email.toLowerCase(); user.passwordHash = await bcrypt.hash(password, 10); user.isGuest = false; saveDb(db);
  sendJson(res, 200, { user: publicUser(user) });
}));
app.post('/api/auth/signout', (req, res) => {
  const token = req.cookies && req.cookies.wltv_session;
  if (token) { delete db.sessions[hashToken(token)]; saveDb(db); }
  res.clearCookie('wltv_session', { path: '/' });
  sendJson(res, 200, { ok: true });
});
app.get('/api/auth/me', (req, res) => { const u = userFromReq(req); sendJson(res, 200, { user: publicUser(u) }); });

// ------------------------------------------------------------------- favorites
app.get('/api/favorites', (req, res) => {
  const u = userFromReq(req);
  if (!u) return sendJson(res, 401, { error: 'Sign in to see your favorites.' });
  sendJson(res, 200, { favorites: db.favorites[u.id] || [], limit: isPro(u) ? null : FREE_FAVORITE_LIMIT, isPro: isPro(u) });
});
app.post('/api/favorites', (req, res) => {
  const u = userFromReq(req);
  if (!u) return sendJson(res, 401, { error: 'Sign in to save favorites.' });
  const item = req.body || {};
  if (!item.id || !item.name || !item.kind) return sendJson(res, 400, { error: 'Favorite needs an id, name and kind.' });
  const list = db.favorites[u.id] || [];
  if (list.some(f => f.id === item.id && f.kind === item.kind)) return sendJson(res, 200, { favorites: list, added: false });
  if (!isPro(u) && list.length >= FREE_FAVORITE_LIMIT) return sendJson(res, 402, { error: `Free accounts can save up to ${FREE_FAVORITE_LIMIT} favorites. Go Pro for unlimited favorites.`, needsPro: true, favorites: list });
  list.push({ id: item.id, kind: item.kind, name: item.name, country: item.country || '', url: item.url || '', addedAt: Date.now() });
  db.favorites[u.id] = list; saveDb(db);
  sendJson(res, 200, { favorites: list, added: true });
});
app.delete('/api/favorites/:kind/:id', (req, res) => {
  const u = userFromReq(req);
  if (!u) return sendJson(res, 401, { error: 'Sign in to manage favorites.' });
  db.favorites[u.id] = (db.favorites[u.id] || []).filter(f => !(f.kind === req.params.kind && f.id === decodeURIComponent(req.params.id)));
  saveDb(db); sendJson(res, 200, { favorites: db.favorites[u.id] });
});

// ----------------------------------------------------------------- billing (Pro)
app.post('/api/billing/checkout', asyncHandler(async (req, res) => {
  const u = userFromReq(req);
  if (!u) return sendJson(res, 401, { error: 'Sign in first, then choose a Pro plan.' });
  const plan = PLANS[req.body && req.body.plan];
  if (!plan) return sendJson(res, 400, { error: 'Choose a plan: monthly or yearly.' });
  if (isPro(u)) return sendJson(res, 200, { alreadyPro: true, user: publicUser(u) });
  if (stripeLive) return sendJson(res, 400, { error: 'Live payments are not enabled on this server. Set STRIPE_MODE=test (or finish the live setup in DEPLOYMENT.md) before taking payments.' });
  if (stripeConfigured) {
    // TEST MODE ONLY: creates a real Stripe test Checkout Session — no real money.
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription', customer_email: u.email || undefined,
      line_items: [{ price: plan.stripePrice, quantity: 1 }],
      success_url: `${BASE_URL}/?pro=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${BASE_URL}/?pro=cancelled`,
      metadata: { userId: u.id, plan: plan.id },
    });
    return sendJson(res, 200, { testMode: true, url: session.url, note: 'Stripe TEST mode — use a test card (4242 4242 4242 4242). No real charge.' });
  }
  // Demo mode: Stripe keys are still placeholders. No charge, no card.
  sendJson(res, 200, { demo: true, testMode: true, url: null, note: 'Demo checkout — Stripe is not connected yet, so nothing is charged and no card is taken. Use “Activate Pro (test)” to try Pro features, or connect Stripe test keys (see README).' });
}));
app.post('/api/billing/demo-activate', (req, res) => {
  // Test-only helper. Refuses to run once live Stripe is enabled.
  if (stripeLive) return sendJson(res, 400, { error: 'Demo activation is disabled in live mode.' });
  const u = userFromReq(req);
  if (!u) return sendJson(res, 401, { error: 'Sign in first.' });
  const plan = PLANS[req.body && req.body.plan] || PLANS.monthly;
  u.isPro = true; u.proPlan = plan.id; u.proSince = Date.now(); saveDb(db);
  sendJson(res, 200, { user: publicUser(u), testMode: true, note: 'TEST MODE ONLY — Pro was activated locally for testing. No payment was taken.' });
});
app.post('/api/billing/cancel-pro', (req, res) => {
  const u = userFromReq(req);
  if (!u) return sendJson(res, 401, { error: 'Sign in first.' });
  u.isPro = false; u.proPlan = null; u.proSince = null; saveDb(db);
  sendJson(res, 200, { user: publicUser(u), note: 'Pro was turned off on this account (test/demo). If you paid via Stripe, cancel in the Stripe customer portal instead — see README.' });
});
// Stripe webhook: only verifies when a webhook secret is set; otherwise logs and ignores.
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), asyncHandler(async (req, res) => {
  if (!stripe || !STRIPE_WEBHOOK_SECRET || STRIPE_WEBHOOK_SECRET.includes('YOUR_')) return sendJson(res, 200, { received: true, note: 'Webhook secret not configured — event ignored (test/demo mode).' });
  const sig = req.headers['stripe-signature'];
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET); }
  catch (e) { return sendJson(res, 400, { error: 'Invalid webhook signature.' }); }
  if (event.type === 'checkout.session.completed') {
    const s = event.data.object; const user = db.users.find(x => x.id === (s.metadata && s.metadata.userId));
    if (user) { user.isPro = true; user.proPlan = (s.metadata && s.metadata.plan) || 'monthly'; user.proSince = Date.now(); saveDb(db); }
  }
  if (event.type === 'customer.subscription.deleted') {
    const s = event.data.object; const user = db.users.find(x => x.id === (s.metadata && s.metadata.userId));
    if (user) { user.isPro = false; user.proPlan = null; user.proSince = null; saveDb(db); }
  }
  sendJson(res, 200, { received: true });
}));

// ------------------------------------------------------------------------ SPA
app.get('/privacy', (req, res) => res.sendFile(path.join(STATIC_DIR, 'privacy.html')));
app.get('*', (req, res) => res.sendFile(path.join(STATIC_DIR, 'index.html')));
app.use((err, req, res, next) => { console.error(err); sendJson(res, 500, { error: 'Something went wrong on the server. Please try again.' }); });

app.listen(PORT, () => console.log(`World Live TV running at ${BASE_URL} — Stripe mode: ${stripeLive ? 'LIVE (payments enabled)' : stripeConfigured ? 'test (Stripe test keys)' : 'demo (no Stripe keys — no charges possible)'}`));
