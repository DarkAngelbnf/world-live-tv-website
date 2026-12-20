/* World Live TV — frontend. No streams hosted here; the browser plays
   public streams directly. Webcams are refreshing frames, not video. */
'use strict';
const $ = s => document.querySelector(s);
const state = { countries: [], mode: 'tv', country: null, items: [], category: 'All', user: null, config: null, favorites: [], current: null, sources: [], sourceIdx: 0, hls: null, webcamTimer: null, tabSwitches: 0 };
const api = async (path, opts) => { const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...(opts || {}) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`); return d; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => (String(n || '?').replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || '?').toUpperCase();

// ------------------------------------------------------------ tabs & config
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.remove('active')); b.classList.add('active');
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + b.dataset.tab).classList.add('active');
  if (b.dataset.tab !== 'explore') maybeInterstitial();
  if (b.dataset.tab === 'favorites') loadFavorites();
  if (b.dataset.tab === 'account') renderAccount();
  if (b.dataset.tab === 'pro') renderPro();
}));
function maybeInterstitial() {
  // Ads: between screens only, free users only, never over a live stream.
  state.tabSwitches++;
  if (state.user && state.user.isPro) return;
  if (state.tabSwitches % 4 === 0 && !$('#playerPanel').hidden === false) {
    if (confirm('Ad · placeholder — this is where an interstitial ad would appear between screens. (No real ad is loaded until AdMob is connected.)\n\nPress OK to continue.')) {}
  }
}
async function init() {
  state.config = await api('/api/config');
  state.user = state.config.user;
  state.countries = (await api('/api/countries')).countries;
  renderCountries(); renderUser(); renderPro(); updateAds();
  $('#stripeModeNote').textContent = state.config.stripeMode === 'live'
    ? 'Live payments are enabled on this server.'
    : state.config.stripeConfigured ? 'Stripe is in TEST mode — use test card 4242 4242 4242 4242. No real charge.'
    : 'Stripe is not connected yet — checkout is a demo and nothing is charged.';
  const q = new URLSearchParams(location.search);
  if (q.get('pro') === 'success') { alert('Pro checkout completed (test mode). Refreshing your account…'); await refreshMe(); }
}
function renderUser() {
  $('#userChip').textContent = !state.user ? 'Guest — not signed in' : state.user.isGuest ? `Guest${state.user.isPro ? ' · Pro' : ''}` : `${state.user.email}${state.user.isPro ? ' · Pro' : ' · Free'}`;
  $('#favCount').textContent = state.favorites.length ? `(${state.favorites.length})` : '';
}
function updateAds() { $('#adBannerTop').hidden = !!(state.user && state.user.isPro); }
async function refreshMe() { const d = await api('/api/auth/me'); state.user = d.user; renderUser(); renderPro(); updateAds(); }

// ------------------------------------------------------------ globe (canvas)
const globe = $('#globe'), gtx = globe.getContext('2d');
let rot = -1.7, autoSpin = true, dragging = false, lastX = 0;
function project(lat, lon) {
  const la = lat * Math.PI / 180, lo = (lon + rot * 180 / Math.PI) * Math.PI / 180;
  const x = Math.cos(la) * Math.sin(lo), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo);
  const R = 280; return { x: 320 + x * R, y: 300 - y * R, z, visible: z > 0 };
}
function drawGlobe() {
  gtx.clearRect(0, 0, 640, 640);
  gtx.beginPath(); gtx.arc(320, 300, 280, 0, Math.PI * 2); gtx.fillStyle = '#0e2238'; gtx.fill(); gtx.strokeStyle = '#38bdf8'; gtx.lineWidth = 2; gtx.stroke();
  // graticule
  gtx.strokeStyle = 'rgba(56,189,248,.25)'; gtx.lineWidth = 1;
  for (let la = -60; la <= 60; la += 30) { gtx.beginPath(); for (let lo = -180; lo <= 180; lo += 5) { const p = project(la, lo); if (p.visible) { const m = lo === -180 ? 'moveTo' : 'lineTo'; gtx[m](p.x, p.y); } } gtx.stroke(); }
  for (const c of state.countries) { const p = project(c.lat, c.lon); if (!p.visible) continue; gtx.beginPath(); gtx.arc(p.x, p.y, state.country === c.code ? 8 : 5, 0, Math.PI * 2); gtx.fillStyle = state.country === c.code ? '#f472b6' : '#38bdf8'; gtx.fill(); gtx.fillStyle = '#e8eef7'; gtx.font = '11px system-ui'; gtx.fillText(c.code, p.x + 8, p.y + 4); }
  if (autoSpin) rot += 0.0015;
  requestAnimationFrame(drawGlobe);
}
globe.addEventListener('pointerdown', e => { dragging = true; autoSpin = false; lastX = e.clientX; globe.setPointerCapture(e.pointerId); });
globe.addEventListener('pointermove', e => { if (!dragging) return; rot += (e.clientX - lastX) * 0.005; lastX = e.clientX; });
globe.addEventListener('pointerup', e => {
  if (!dragging) return; dragging = false;
  const r = globe.getBoundingClientRect(); const mx = (e.clientX - r.left) * (640 / r.width), my = (e.clientY - r.top) * (640 / r.height);
  let best = null, bestD = 30;
  for (const c of state.countries) { const p = project(c.lat, c.lon); if (!p.visible) continue; const d = Math.hypot(p.x - mx, p.y - my); if (d < bestD) { bestD = d; best = c; } }
  if (best) selectCountry(best.code);
});
drawGlobe();

// ------------------------------------------------------------ countries/items
function renderCountries(filter = '') {
  const list = state.countries.filter(c => c.name.toLowerCase().includes(filter.toLowerCase()));
  $('#countryList').innerHTML = list.map(c => `<button data-code="${c.code}" class="${state.country === c.code ? 'active' : ''}"><span>${esc(c.name)}</span><span>${c.code}</span></button>`).join('') || '<p class="status">No countries match.</p>';
  document.querySelectorAll('#countryList button').forEach(b => b.addEventListener('click', () => selectCountry(b.dataset.code)));
}
$('#countrySearch').addEventListener('input', e => renderCountries(e.target.value));
document.querySelectorAll('.mode-row button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.mode-row button').forEach(x => x.classList.remove('active')); b.classList.add('active'); state.mode = b.dataset.mode;
  if (state.country) loadCountryItems();
}));
async function selectCountry(code) {
  state.country = code; state.category = 'All'; renderCountries($('#countrySearch').value);
  const c = state.countries.find(x => x.code === code);
  $('#countryTitle').textContent = `${c.name} — ${state.mode === 'tv' ? 'Live TV' : state.mode === 'radio' ? 'Radio' : 'Webcams'}`;
  $('#countryPanel').hidden = false; $('#countryPanel').scrollIntoView({ behavior: 'smooth' });
  await loadCountryItems();
}
$('#closeCountry').addEventListener('click', () => { $('#countryPanel').hidden = true; state.country = null; renderCountries(); });
async function loadCountryItems() {
  const list = $('#itemList'), status = $('#itemStatus'); list.innerHTML = ''; status.textContent = 'Loading…';
  try {
    if (state.mode === 'tv') {
      const d = await api(`/api/tv/${state.country}`);
      state.items = d.channels.map(ch => ({ ...ch, kind: 'tv', id: ch.name }));
      renderChips([...new Set(d.channels.map(c => c.group))]);
      status.textContent = d.count ? `${d.count} channels. Some may be offline or geo-blocked.` : 'No channels listed for this country.';
    } else if (state.mode === 'radio') {
      const d = await api(`/api/radio?country=${state.country}`);
      state.items = d.stations.map(s => ({ ...s, kind: 'radio', id: s.id, group: (s.tags || '').split(',')[0] || 'Radio' }));
      renderChips([...new Set(state.items.map(s => s.group).filter(Boolean))]);
      status.textContent = d.stations.length ? `${d.stations.length} stations.` : 'No stations listed for this country.';
    } else {
      const d = await api(`/api/webcams?country=${state.country}&limit=24`);
      state.items = d.webcams.map(w => ({ ...w, kind: 'webcam', id: w.id, name: w.title, group: w.category }));
      renderChips([...new Set(state.items.map(s => s.group).filter(Boolean))]);
      status.textContent = d.webcams.length ? `${d.webcams.length} cameras — live refreshing frames, not video.` : 'No webcams listed for this country. Try another country.';
    }
    renderItems();
  } catch (e) { status.textContent = e.message; }
}
function renderChips(groups) {
  const chips = ['All', ...groups.slice(0, 12)];
  $('#categoryChips').innerHTML = chips.map(g => `<button data-g="${esc(g)}" class="${state.category === g ? 'active' : ''}">${esc(g)}</button>`).join('');
  document.querySelectorAll('#categoryChips button').forEach(b => b.addEventListener('click', () => { state.category = b.dataset.g; renderChips(groups); renderItems(); }));
}
function filteredItems() {
  const q = ($('#itemSearch').value || '').toLowerCase();
  return state.items.filter(i => (state.category === 'All' || i.group === state.category) && (!q || i.name.toLowerCase().includes(q)));
}
$('#itemSearch').addEventListener('input', renderItems);
function renderItems() {
  const items = filteredItems();
  $('#itemList').innerHTML = items.map(i => {
    const badges = [i.geoBlocked ? '<span class="badge">Geo-blocked</span>' : '', i.not247 ? '<span class="badge">Not 24/7</span>' : '', i.kind === 'webcam' ? '<span class="badge">Live frame</span>' : ''].join('');
    const sub = i.kind === 'tv' ? esc(i.group || '') : i.kind === 'radio' ? esc([i.country, i.tags].filter(Boolean).join(' · ')) : esc([i.category, i.attribution].filter(Boolean).join(' · '));
    return `<div class="item"><div class="mono">${initials(i.name)}</div><div class="grow"><b>${esc(i.name)}</b><small>${sub}</small></div>${badges}<button class="btn" data-play="${esc(i.id)}">▶ Play</button></div>`;
  }).join('') || '<p class="status">Nothing matches — try another category or search.</p>';
  document.querySelectorAll('#itemList [data-play]').forEach(b => b.addEventListener('click', () => playItem(filteredItems().find(i => String(i.id) === b.dataset.play))));
}
$('#surpriseBtn').addEventListener('click', () => { const items = filteredItems(); if (items.length) playItem(items[Math.floor(Math.random() * items.length)]); });

// ------------------------------------------------------------ player
function playItem(item) {
  if (!item) return;
  clearInterval(state.webcamTimer);
  state.current = item; state.sources = item.kind === 'tv' ? (item.urls || []) : item.kind === 'radio' ? [item.url] : []; state.sourceIdx = 0;
  $('#playerPanel').hidden = false; $('#playerError').hidden = true; $('#retryBtn').hidden = true; $('#nextSourceBtn').hidden = state.sources.length < 2;
  $('#nowPlayingTitle').textContent = item.name;
  $('#videoPlayer').style.display = item.kind === 'tv' ? '' : 'none';
  $('#audioPlayer').style.display = item.kind === 'radio' ? '' : 'none';
  $('#webcamView').hidden = item.kind !== 'webcam';
  $('#proNote').textContent = state.user && state.user.isPro ? 'Pro: picture-in-picture and casting are unlocked.' : 'Picture-in-picture and casting are Pro features — free accounts can still watch and listen.';
  if (item.kind === 'webcam') { showWebcam(item); }
  else if (state.sources.length) { startStream(state.sources[0]); }
  $('#playerPanel').scrollIntoView({ behavior: 'smooth' });
}
function showWebcam(item) {
  const load = () => { $('#webcamImg').src = item.previewUrl; $('#webcamMeta').textContent = `${item.attribution ? 'Source: ' + item.attribution + ' · ' : ''}Last frame age: ${item.lastFrameAgeS ?? '?'}s · refreshes about every ${item.refreshIntervalS || 60}s`; };
  load(); state.webcamTimer = setInterval(async () => { try { const d = await api(`/api/webcams?country=${state.country || ''}&limit=48`); const fresh = d.webcams.find(w => w.id === item.id); if (fresh) { item.previewUrl = fresh.previewUrl; item.lastFrameAgeS = fresh.lastFrameAgeS; load(); } } catch {} }, Math.max(15000, (item.refreshIntervalS || 60) * 1000));
}
function startStream(url) {
  const v = $('#videoPlayer'), a = $('#audioPlayer');
  if (state.hls) { state.hls.destroy(); state.hls = null; }
  const el = state.current.kind === 'tv' ? v : a;
  const onErr = () => showPlayerError(`This stream isn't answering right now. It may be offline or region-limited.`);
  el.onplaying = () => { $('#playerError').hidden = true; };
  el.onerror = onErr;
  if (state.current.kind === 'tv' && window.Hls && Hls.isSupported()) {
    const hls = new Hls({ maxBufferLength: 30 }); state.hls = hls;
    hls.loadSource(url); hls.attachMedia(v); hls.on(Hls.Events.ERROR, (e, data) => { if (data.fatal) onErr(); });
    v.play().catch(() => {});
  } else { el.src = url; el.play().catch(onErr); }
}
function showPlayerError(msg) { const e = $('#playerError'); e.textContent = msg; e.hidden = false; $('#retryBtn').hidden = false; }
$('#retryBtn').addEventListener('click', () => { if (state.sources[state.sourceIdx]) startStream(state.sources[state.sourceIdx]); });
$('#nextSourceBtn').addEventListener('click', () => { state.sourceIdx = (state.sourceIdx + 1) % state.sources.length; startStream(state.sources[state.sourceIdx]); });
$('#closePlayer').addEventListener('click', () => { $('#playerPanel').hidden = true; $('#videoPlayer').pause(); $('#audioPlayer').pause(); clearInterval(state.webcamTimer); });
$('#pipBtn').addEventListener('click', async () => {
  if (!state.user || !state.user.isPro) { alert('Picture-in-picture is a Pro feature. Go to the Go Pro tab to upgrade.'); return; }
  try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await $('#videoPlayer').requestPictureInPicture(); }
  catch { alert('Picture-in-picture is not available for this stream in this browser.'); }
});
$('#favBtn').addEventListener('click', async () => { if (!state.current) return; await toggleFavorite(state.current); });
async function toggleFavorite(item) {
  try { const d = await api('/api/favorites', { method: 'POST', body: JSON.stringify({ id: String(item.id), kind: item.kind, name: item.name, country: state.country || item.country || '', url: (item.urls && item.urls[0]) || item.url || '' }) }); state.favorites = d.favorites; renderUser(); alert(d.added ? 'Saved to your favorites.' : 'Already in your favorites.'); }
  catch (e) { if (e.message.includes('402') || e.message.includes('Go Pro')) { alert(e.message + ' Open the Go Pro tab to upgrade.'); } else alert(e.message); }
}
async function loadFavorites() {
  try { const d = await api('/api/favorites'); state.favorites = d.favorites; renderUser();
    $('#favStatus').textContent = d.isPro ? 'Pro — unlimited favorites.' : `Free — ${d.favorites.length} of ${d.limit} favorites used.`;
    $('#favList').innerHTML = d.favorites.map(f => `<div class="item"><div class="mono">${initials(f.name)}</div><div class="grow"><b>${esc(f.name)}</b><small>${esc(f.kind)} · ${esc(f.country || '')}</small></div><button class="btn secondary" data-del="${esc(f.kind)}|${esc(f.id)}">Remove</button></div>`).join('') || '<p class="status">No favorites yet.</p>';
    document.querySelectorAll('#favList [data-del]').forEach(b => b.addEventListener('click', async () => { const [kind, id] = b.dataset.del.split('|'); const d2 = await api(`/api/favorites/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' }); state.favorites = d2.favorites; loadFavorites(); }));
  } catch (e) { $('#favStatus').textContent = 'Sign in to see your favorites.'; $('#favList').innerHTML = ''; }
}

// ------------------------------------------------------------ account & Pro
function renderAccount() {
  const u = state.user;
  $('#accountBox').innerHTML = u ? `<p><strong>${u.isGuest ? 'Signed in as guest' : esc(u.email)}</strong> · ${u.isPro ? `Pro (${esc(u.proPlan || '')})` : 'Free plan'}</p>${u.isGuest ? '<p class="note">Claim this guest account with an email and password — your favorites move with it.</p><form id="claimForm"><input name="email" type="email" placeholder="Email" required><input name="password" type="password" placeholder="Password (8+ characters)" required minlength="8"><button class="btn primary" type="submit">Claim account</button></form>' : ''}<button id="signoutBtn" class="btn secondary">Sign out</button>` : '<p>Not signed in. Use the forms below, or continue as a guest.</p>';
  const so = $('#signoutBtn'); if (so) so.addEventListener('click', async () => { await api('/api/auth/signout', { method: 'POST' }); state.user = null; state.favorites = []; renderUser(); renderAccount(); });
  const cf = $('#claimForm'); if (cf) cf.addEventListener('submit', async e => { e.preventDefault(); try { const d = await api('/api/auth/claim', { method: 'POST', body: JSON.stringify({ email: cf.email.value, password: cf.password.value }) }); state.user = d.user; $('#authMsg').textContent = 'Account claimed.'; renderUser(); renderAccount(); } catch (err) { $('#authMsg').textContent = err.message; } });
}
$('#signinForm').addEventListener('submit', async e => { e.preventDefault(); try { const d = await api('/api/auth/signin', { method: 'POST', body: JSON.stringify({ email: e.target.email.value, password: e.target.password.value }) }); state.user = d.user; $('#authMsg').textContent = 'Signed in.'; renderUser(); renderAccount(); } catch (err) { $('#authMsg').textContent = err.message; } });
$('#signupForm').addEventListener('submit', async e => { e.preventDefault(); try { const d = await api('/api/auth/signup', { method: 'POST', body: JSON.stringify({ email: e.target.email.value, password: e.target.password.value }) }); state.user = d.user; $('#authMsg').textContent = 'Account created — signed in.'; renderUser(); renderAccount(); } catch (err) { $('#authMsg').textContent = err.message; } });
$('#guestBtn').addEventListener('click', async () => { const d = await api('/api/auth/guest', { method: 'POST' }); state.user = d.user; $('#authMsg').textContent = 'Signed in as guest.'; renderUser(); renderAccount(); });
function renderPro() {
  if (!state.config) return;
  $('#proBenefits').innerHTML = state.config.plans[0].benefits.map(b => `<li>${esc(b)}</li>`).join('');
  const u = state.user;
  $('#proCard').innerHTML = u && u.isPro
    ? `<p><strong>You're Pro (${esc(u.proPlan || '')})</strong> — thank you. Ads are off, favorites are unlimited.</p><button id="cancelProBtn" class="btn secondary">Turn off Pro (test)</button>`
    : state.config.plans.map(p => `<p><strong>${esc(p.name)}</strong> — $${p.price}/${p.interval === 'month' ? 'month' : 'year'} <button class="btn primary" data-plan="${p.id}">Go Pro — $${p.price}</button></p>`).join('') + `<p class="note">${state.config.stripeConfigured ? 'Stripe TEST mode — test card 4242 4242 4242 4242. No real charge.' : 'Demo checkout — Stripe is not connected yet, so nothing is charged. “Activate Pro (test)” below lets you try Pro features.'}</p><button id="demoProBtn" class="btn secondary">Activate Pro (test — no charge)</button>`;
  document.querySelectorAll('#proCard [data-plan]').forEach(b => b.addEventListener('click', async () => {
    try { const d = await api('/api/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: b.dataset.plan }) });
      if (d.url) { location.href = d.url; } else { alert(d.note || 'Demo checkout.'); }
    } catch (e) { alert(e.message); }
  }));
  const demo = $('#demoProBtn'); if (demo) demo.addEventListener('click', async () => { const d = await api('/api/billing/demo-activate', { method: 'POST', body: JSON.stringify({ plan: 'monthly' }) }); state.user = d.user; renderUser(); renderPro(); alert(d.note); });
  const cancel = $('#cancelProBtn'); if (cancel) cancel.addEventListener('click', async () => { const d = await api('/api/billing/cancel-pro', { method: 'POST' }); state.user = d.user; renderUser(); renderPro(); });
}
init().catch(e => { document.body.insertAdjacentHTML('beforeend', `<p class="error">Could not load the app: ${esc(e.message)}</p>`); });
