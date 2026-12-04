#!/usr/bin/env node
// Painter LIVE server: website + one "room" per TikTok username.
//
//   node bridge.js              local use: open http://localhost:3000
//   PUBLIC=1 node bridge.js     hosted for everyone (see README, "Host it for everyone")
//
// Anyone can open  /overlay/?u=<tiktok username>  (as a Link source, Browser source or in a window to screen share).
// The server connects to that LIVE by itself, retries until the account is LIVE, and closes idle rooms.
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_OVERLAY = path.join(__dirname, 'overlay');
const ROOT_SITE = path.join(__dirname, 'site');

const PUBLIC = process.env.PUBLIC === '1';                       // hosted for everyone (stricter rules)
const HOST = process.env.HOST || (PUBLIC ? '0.0.0.0' : '127.0.0.1');
const PORT = Number(process.env.PORT || 3000);
const MAX_ROOMS = Number(process.env.MAX_ROOMS || (PUBLIC ? 30 : 10));
const IDLE_MS = Number(process.env.IDLE_MINUTES || 10) * 60_000; // a room with nobody watching closes after this
const RETRY_MS = Number(process.env.RETRY_SECONDS || 20) * 1000; // how often to retry after a real error
const LIVE_CHECK_MS = Math.max(500, Number(process.env.LIVE_CHECK_SECONDS || 1) * 1000); // how often to check whether the account is LIVE yet
let SIGN_KEY = (process.env.EULER_API_KEY || '').trim();          // Euler Stream key: the connector needs it for signing (eulerstream.com)
if (!SIGN_KEY) { try { SIGN_KEY = fs.readFileSync(new URL('./apikey.txt', import.meta.url), 'utf8').trim(); } catch { /* no key file */ } }
const DUMP = !!process.env.DUMP;                                 // DUMP=1 prints the first raw event of each kind
const args = process.argv.slice(2);

/* ---------- tiny helpers ---------- */
const NAME_RE = /^[a-z0-9._-]{1,40}$/;
const normName = (s) => { const n = String(s || '').trim().replace(/^@/, '').toLowerCase(); return NAME_RE.test(n) ? n : ''; };
const isDemo = (n) => n.startsWith('demo-');
const hits = new Map();
function limited(key, max, ms) {
  const now = Date.now(), a = (hits.get(key) || []).filter((t) => now - t < ms);
  if (a.length >= max) { hits.set(key, a); return true; }
  a.push(now); hits.set(key, a); return false;
}
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.length || now - a[a.length - 1] > 3600e3) hits.delete(k); }, 600e3).unref();
const ipOf = (req) => (PUBLIC && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';

/* ---------- reading TikTok's event objects (field names differ between library versions) ---------- */
const first = (x) => (Array.isArray(x) ? x.find((v) => typeof v === 'string') : x);
function avatarOf(d) {
  const u = d.user || {};
  const cands = [
    (u.profilePicture?.url), (u.profilePicture?.urls), (u.profilePicture?.urlList),
    u.profilePictureUrl, d.profilePictureUrl,
    (u.avatarLarger?.urlList), (u.avatarMedium?.urlList), (u.avatarThumb?.urlList),
  ];
  const urls = [].concat(...cands.map((x) => (Array.isArray(x) ? x : [x]))).filter((x) => typeof x === 'string' && x.startsWith('http'));
  return urls.find((x) => !/\.heic(\?|$)/i.test(x)) || urls[0] || '';   // browsers cannot show .heic: prefer jpeg/webp
}
function userOf(d) {
  const u = d.user || {};
  const id = String(u.userId ?? d.userId ?? u.uniqueId ?? d.uniqueId ?? '');
  return { userId: id, nickname: u.nickname ?? d.nickname ?? u.uniqueId ?? d.uniqueId ?? 'viewer', avatarUrl: avatarOf(d) };
}

/* ---------- gift prices (loaded once from TikTok and shared by all rooms) ---------- */
const giftPrice = new Map(); // giftId -> { name, coins }
let giftsLoadedAt = 0, priceCheck = null;
async function ensureGifts(c) {
  if (Date.now() - giftsLoadedAt < 6 * 3600e3 && giftPrice.size) return;
  try {
    const gifts = await c.fetchAvailableGifts();
    giftPrice.clear();
    for (const g of gifts || []) giftPrice.set(String(g.id), { name: g.name, coins: g.diamond_count });
    const find = (re) => [...giftPrice.values()].find((g) => re.test(g.name))?.coins ?? null;
    priceCheck = { rose: find(/^rose$/i), rosa: find(/^rosa$/i), heartMe: find(/^heart me$/i) };
    giftsLoadedAt = Date.now();
    console.log(`Loaded ${giftPrice.size} gifts. Rose=${priceCheck.rose} Rosa=${priceCheck.rosa} Heart Me=${priceCheck.heartMe} (expect 1, 10, 1)`);
  } catch (e) { console.warn('Could not load the gift list (will use prices from events):', e.message); }
}
let libPromise = null;
const getLib = () => (libPromise ||= import('tiktok-live-connector'));

/* ---------- rooms ---------- */
const rooms = new Map(); // username -> room
function broadcast(room, obj) { const line = `data: ${JSON.stringify(obj)}\n\n`; for (const res of room.clients) res.write(line); }
function setStatus(room, patch) { Object.assign(room.status, patch); broadcast(room, { type: 'status', username: room.name, ...room.status }); }
function emit(room, evt) { room.status.counts[evt.type]++; broadcast(room, evt); }

function createRoom(name) {
  if (rooms.size >= MAX_ROOMS) return null;
  const room = { name, clients: new Set(), conn: null, connecting: false, mockTimer: null, retryTimer: null, idleTimer: null, status: { state: 'idle', message: '', mock: false, price: null, counts: { gift: 0, like: 0, follow: 0 } } };
  rooms.set(name, room);
  if (!isDemo(name)) connectRoom(room);
  return room;
}
function closeRoom(room) {
  clearTimeout(room.retryTimer); clearTimeout(room.idleTimer); clearInterval(room.mockTimer);
  if (room.conn) { const c = room.conn; room.conn = null; try { c.disconnect(); } catch (e) { /* already closed */ } }
  for (const res of room.clients) res.end();
  rooms.delete(room.name);
}
// Turns raw TikTok events (from either connection method) into overlay events.
function makeHandlers(room, live) {
  const dumped = new Set(), streaks = new Map();
  const dump = (kind, d) => { if (DUMP && !dumped.has(kind)) { dumped.add(kind); console.log(`--- first ${kind} event (${room.name}) ---\n`, JSON.stringify(d, null, 1).slice(0, 3000)); } };

  const gift = (d) => {
    if (!live()) return; dump('gift', d);
    const giftId = String(d.giftId ?? d.giftDetails?.id ?? '');
    const info = giftPrice.get(giftId);
    const coins = info?.coins ?? d.extendedGiftInfo?.diamond_count ?? d.giftDetails?.diamondCount ?? d.diamondCount ?? 0;
    const name = info?.name ?? d.giftName ?? d.giftDetails?.giftName ?? d.extendedGiftInfo?.name ?? '';
    const streakable = (d.giftDetails?.giftType ?? d.giftType) === 1;
    let count = 1;
    if (streakable) {                                  // a combo (Rose x94...): count each new gift as it arrives, never wait for the end
      const key = String(d.user?.userId ?? d.userId ?? d.user?.uniqueId ?? d.uniqueId ?? '') + ':' + giftId, now = Date.now();
      for (const [k, v] of streaks) if (now - v.at > 30000) streaks.delete(k);
      const total = Math.max(1, d.repeatCount || 1), prev = streaks.get(key);
      if (prev && prev.ended && d.repeatEnd && total === prev.n) return;   // the same end message delivered twice
      const seen = prev && !prev.ended && total >= prev.n ? prev.n : 0;   // a lower number (or a finished combo) means a new combo has started
      streaks.set(key, { n: total, at: now, ended: !!d.repeatEnd });
      count = total - seen;
      if (count <= 0) return;                          // nothing new since the last event of this combo
    }
    emit(room, { type: 'gift', ...userOf(d), giftId, giftName: name, coins, count });
  };
  const like = (d) => { if (!live()) return; dump('like', d); emit(room, { type: 'like', ...userOf(d), count: d.likeCount || d.count || 1 }); };
  const follow = (d) => { if (!live()) return; dump('follow', d); emit(room, { type: 'follow', ...userOf(d) }); };
  return { gift, like, follow };
}

const SIGN_RE = /sign|euler|rate.?limit|payload|\b(401|403|429)\b/i;
function scheduleRetry(room, message, signProblem, waiting) {
  room.fails = (room.fails || 0) + 1;
  // when the signing service is the problem, retrying fast only makes its limit worse: slow down
  const wait = waiting ? LIVE_CHECK_MS : signProblem ? Math.min(RETRY_MS * (1 + room.fails), 120000) : RETRY_MS;
  if (!waiting || room.status.state !== 'waiting') setStatus(room, waiting ? { state: 'waiting', message } : { state: 'error', message: `${message} Trying again in ${Math.round(wait / 1000)} seconds.` });
  clearTimeout(room.retryTimer); room.retrying = false;
  if (room.clients.size > 0 && rooms.get(room.name) === room) { room.retrying = true; room.retryTimer = setTimeout(() => connectRoom(room), wait); }
}

/* ---------- Euler's hosted WebSocket (works on the free Community plan, no signing needed) ---------- */
const CLOUD_URL = process.env.EULER_WS_URL || 'wss://ws.eulerstream.com';
const CLOUD_CHECK_MS = Math.max(2000, Number(process.env.CLOUD_CHECK_SECONDS || 30) * 1000);   // the free plan allows about 1,500 requests a day, so do not ask every second
function connectCloud(room) {
  if (room.conn || isDemo(room.name)) return;
  if (!globalThis.WebSocket) { setStatus(room, { state: 'error', message: 'This needs Node 22 or newer (install it from nodejs.org), then restart.' }); return; }
  room.cloud = true; room.connecting = true; room.retrying = false; clearTimeout(room.retryTimer);
  if (room.status.state !== 'waiting' && room.status.state !== 'error') setStatus(room, { state: 'connecting', message: `Connecting to @${room.name} through Euler's free cloud connection…` });
  let ws, closedByUs = false;
  try { ws = new WebSocket(`${CLOUD_URL}?uniqueId=${encodeURIComponent(room.name)}&apiKey=${encodeURIComponent(SIGN_KEY)}`); }
  catch (e) { room.connecting = false; scheduleRetry(room, `Could not start the cloud connection (${String(e?.message || e).slice(0, 80)}).`); return; }
  const conn = { cloud: true, disconnect() { closedByUs = true; try { ws.close(); } catch (e) { /* closed */ } } };
  room.conn = conn;
  const live = () => room.conn === conn;
  const H = makeHandlers(room, live), seen = new Set();
  ws.onopen = () => { if (!live()) return; room.connecting = false; room.fails = 0; setStatus(room, { state: 'connected', message: `Connected to @${room.name} (Euler cloud)` }); console.log(`Connected to @${room.name} through Euler's cloud connection.`); };
  ws.onmessage = (ev) => {
    if (!live()) return;
    let payload; try { payload = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')); } catch (e) { return; }
    const list = Array.isArray(payload.messages) ? payload.messages : Array.isArray(payload) ? payload : [payload];
    for (const m of list) {
      const type = String(m?.type ?? m?.event ?? m?.method ?? m?.name ?? '').toLowerCase(), d = m?.data ?? m?.payload ?? m;
      if (!type || !d) continue;
      if (!seen.has(type)) { seen.add(type); if (seen.size <= 40) console.log(`[${room.name}] first "${type}" message from the cloud:`, JSON.stringify(m).slice(0, 700)); }
      if (/gift/.test(type)) H.gift(d);
      else if (/like/.test(type)) H.like(d);
      else if (/follow/.test(type) || (/social/.test(type) && /follow/i.test(String(d.displayType ?? d.action ?? d.label ?? '')))) H.follow(d);
    }
  };
  ws.onclose = (ev) => {
    room.connecting = false; if (!live() || closedByUs) return; room.conn = null;
    const code = ev && ev.code;
    if (code === 4404) return scheduleCloudWait(room);
    if (code === 4429) return scheduleRetry(room, 'Euler says too many connections are open for your key. Close other overlays or wait a bit.', true);
    if (code === 1000 || code === 1001 || code === 1005) return scheduleCloudWait(room);   // stream ended
    scheduleRetry(room, `Euler's cloud connection closed (code ${code || 'unknown'}). Check that the key is right and that the account is allowed to use WebSockets.`, true);
  };
  ws.onerror = () => { /* the close event that follows tells us why */ };
}
function scheduleCloudWait(room) {
  room.fails = 0; room.cloud = true;
  const msg = `@${room.name} is not LIVE right now. Start your LIVE and this connects by itself (checking every ${Math.round(CLOUD_CHECK_MS / 1000)} seconds on the free plan).`;
  if (room.status.state !== 'waiting' || room.status.message !== msg) setStatus(room, { state: 'waiting', message: msg });
  clearTimeout(room.retryTimer); room.retrying = false;
  if (room.clients.size > 0 && rooms.get(room.name) === room) { room.retrying = true; room.retryTimer = setTimeout(() => { room.retrying = false; connectCloud(room); }, CLOUD_CHECK_MS); }
}

async function connectRoom(room) {
  if (room.conn || room.connecting || isDemo(room.name)) return;
  if (room.cloud && SIGN_KEY) return connectCloud(room);   // this account's key cannot sign (Business plan needed): use Euler's free cloud connection
  room.connecting = true; room.retrying = false; clearTimeout(room.retryTimer);
  if (room.status.state !== 'waiting' && room.status.state !== 'error') setStatus(room, { state: 'connecting', message: `Connecting to @${room.name}…` });   // no flicker while retrying
  let lib;
  try { lib = await getLib(); }
  catch (e) { room.connecting = false; setStatus(room, { state: 'error', message: 'The server is missing tiktok-live-connector. Run "npm install" and restart.' }); return; }
  const { TikTokLiveConnection, WebcastEvent } = lib;
  const c = new TikTokLiveConnection(room.name, { enableExtendedGiftInfo: true, ...(SIGN_KEY ? { signApiKey: SIGN_KEY } : {}) });
  room.conn = c;
  const live = () => room.conn === c;
  const H = makeHandlers(room, live);
  c.on(WebcastEvent.GIFT, H.gift); c.on(WebcastEvent.LIKE, H.like); c.on(WebcastEvent.FOLLOW, H.follow);
  try { c.on('disconnected', () => { if (live()) { room.conn = null; scheduleRetry(room, `Disconnected from @${room.name}.`); } }); } catch (e) { /* not supported */ }
  try { c.on('error', (e) => { if (room.status.state !== 'waiting') console.warn(`[${room.name}] connector error:`, e?.info || e?.exception?.message || e); }); } catch (e) { /* not supported */ }

  c.connect()
    .then(() => { room.connecting = false; room.fails = 0; ensureGifts(c).then(() => { if (live() && room.status.state === 'connected') setStatus(room, { price: priceCheck }); }).catch(() => {}); if (live()) { console.log(`Connected to @${room.name}`); setStatus(room, { state: 'connected', message: `Connected to @${room.name}`, price: priceCheck }); } })
    .catch((e) => {
      room.connecting = false; if (!live()) return; room.conn = null;
      const why = String(e?.message || e), sign = SIGN_RE.test(why);
      if (!/isn'?t online|not online|not live|offline/i.test(why)) console.warn(`[${room.name}] connect failed:`, why.slice(0, 300));
      if (/business plan/i.test(why) && SIGN_KEY) { console.log(`Euler's signing needs a Business plan, so switching @${room.name} to Euler's free cloud connection.`); room.cloud = true; return connectCloud(room); }
      if (/business plan/i.test(why)) scheduleRetry(room, "Euler Stream's signing now needs a paid Business plan. Add a free Euler key (apikey.txt) and this switches to their free cloud connection by itself.", true);
      else if (sign) scheduleRetry(room, SIGN_KEY
        ? `TikTok's signing service refused the request (${why.slice(0, 90)}). Check that your Euler key is valid and not over its limit.`
        : `TikTok's signing service refused the request. It needs a free Euler Stream key: get one at eulerstream.com, put it in a file named apikey.txt next to start.bat (or set EULER_API_KEY), then restart.`, true);
      else if (/isn'?t online|not online|not live|offline/i.test(why)) scheduleRetry(room, `@${room.name} is not LIVE right now. Start your LIVE and this connects by itself (checking every second).`, false, true);
      else scheduleRetry(room, `Could not connect to @${room.name} (${why.slice(0, 80)}).`);
    });
}
function startMock(room) {
  clearInterval(room.mockTimer);
  const people = ['Mia', 'Leo', 'Zoe', 'Kenji', 'Amara', 'Noah', 'Luna', 'Omar', 'Ivy', 'Sven', 'Priya', 'Tariq'];
  const gifts = [['Rose', 1, 5655], ['Rose', 1, 5655], ['Heart Me', 1, 7934], ['Rosa', 10, 8913], ['Finger Heart', 5, 5487], ['Hand Hearts', 100, 5650]];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  setStatus(room, { state: 'connected', mock: true, message: 'Fake viewers are sending gifts, likes and follows' });
  room.mockTimer = setInterval(() => {
    const n = pick(people), u = { userId: 'm_' + n, nickname: n, avatarUrl: 'mock:' + n }, r = Math.random();
    if (r < 0.7) { const [name, coins, id] = pick(gifts); emit(room, { type: 'gift', ...u, giftId: String(id), giftName: name, coins, count: 1 }); }
    else if (r < 0.9) emit(room, { type: 'like', ...u, count: 10 + Math.floor(Math.random() * 30) });
    else emit(room, { type: 'follow', ...u });
  }, 2500);
}

/* ---------- HTTP ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4' };
// Only fetch avatars from TikTok's image CDNs (so this can't be used as an open proxy).
const AVATAR_HOSTS = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|tiktokv\.com|tiktokv\.us|ibytedtos\.com|byteimg\.com|ibyteimg\.com)$/i;
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', ...SEC }); res.end(JSON.stringify(obj)); };
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = ''; req.on('data', (d) => { b += d; if (b.length > 4096) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(e); } });
  });
}
function serveFile(res, root, rel) {
  try { rel = decodeURIComponent(rel); } catch (e) { res.writeHead(400); return res.end(); }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...SEC });
    res.end(data);
  });
}
function sseHeaders(res) { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', ...SEC }); }
function sseError(res, message) { sseHeaders(res); res.write(`retry: 15000\ndata: ${JSON.stringify({ type: 'status', state: 'error', message })}\n\n`); res.end(); }
const sameOrigin = (req) => { if (!req.headers.origin) return true; try { return new URL(req.headers.origin).host === req.headers.host; } catch (e) { return false; } };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname, ip = ipOf(req);

  if (p === '/healthz') return json(res, 200, { ok: true, rooms: rooms.size, public: PUBLIC, ...(PUBLIC ? {} : { keyTail: SIGN_KEY ? SIGN_KEY.slice(-4) : '' }) });

  if (p === '/events') {
    const name = normName(url.searchParams.get('u'));
    if (!name) { res.writeHead(400); return res.end('add ?u=<tiktok username>'); }
    let room = rooms.get(name);
    if (!room) {
      if (limited('room:' + ip, 8, 10 * 60_000)) return sseError(res, 'Too many new overlays from your network. Please wait a few minutes.');
      room = createRoom(name);
      if (!room) return sseError(res, 'The server is full right now. Please try again in a few minutes.');
    }
    sseHeaders(res);
    res.write(`data: ${JSON.stringify({ type: 'status', username: room.name, ...room.status })}\n\n`);
    room.clients.add(res); clearTimeout(room.idleTimer);
    if (!room.conn && !room.connecting && !room.retrying && !isDemo(room.name)) connectRoom(room);   // a page is watching again: resume checking
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ping); room.clients.delete(res);
      if (room.clients.size === 0 && rooms.get(room.name) === room) room.idleTimer = setTimeout(() => closeRoom(room), IDLE_MS);
    });
    return;
  }

  if (p === '/avatar') {
    if (limited('av:' + ip, 600, 60_000)) { res.writeHead(429); return res.end('slow down'); }
    try {
      const target = new URL(url.searchParams.get('u') || '');
      if (target.protocol !== 'https:' || !AVATAR_HOSTS.test(target.hostname)) { res.writeHead(403); return res.end('blocked host'); }
      let r, hop = target;
      for (let n = 0; n < 4; n++) {                 // follow redirects by hand so every hop stays on a TikTok image host
        r = await fetch(hop, { headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'manual' });
        if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
          hop = new URL(r.headers.get('location'), hop);
          if (hop.protocol !== 'https:' || !AVATAR_HOSTS.test(hop.hostname)) { res.writeHead(403); return res.end('blocked redirect'); }
          continue;
        }
        break;
      }
      if (!r.ok) { res.writeHead(502); return res.end('upstream ' + r.status); }
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 5 * 1024 * 1024) { res.writeHead(413); return res.end('too big'); }
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'public, max-age=3600', ...SEC });
      return res.end(buf);
    } catch (e) { res.writeHead(400); return res.end('bad url'); }
  }

  if (p.startsWith('/api/')) {
    if (req.method === 'GET' && p === '/api/status') { const r = rooms.get(normName(url.searchParams.get('u'))); return r ? json(res, 200, { username: r.name, ...r.status }) : json(res, 404, { error: 'no such room' }); }
    if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
    if (!sameOrigin(req)) return json(res, 403, { error: 'bad origin' });
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { error: 'send JSON' });
    if (limited('api:' + ip, 240, 60_000)) return json(res, 429, { error: 'slow down' });
    let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: 'bad body' }); }
    if (p === '/api/keyshow') {                   // show the saved key to its owner (own computer only)
      if (PUBLIC || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) return json(res, 403, { error: 'only on your own computer' });
      return json(res, 200, { key: SIGN_KEY });
    }
    if (p === '/api/key') {                       // change the Euler key from the page (own computer only)
      if (PUBLIC) return json(res, 403, { error: 'On a hosted server set EULER_API_KEY in the host settings instead.' });
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) return json(res, 403, { error: 'only on your own computer' });
      const k = String(body.key || '').trim();
      if (k && !/^[A-Za-z0-9_.\-]{6,200}$/.test(k)) return json(res, 400, { error: 'That does not look like a key. Paste only the key itself.' });
      try { fs.writeFileSync(new URL('./apikey.txt', import.meta.url), k); } catch (e) { return json(res, 500, { error: 'Could not save the key file.' }); }
      SIGN_KEY = k;
      for (const r of rooms.values()) if (!isDemo(r.name) && !r.conn) { r.fails = 0; r.cloud = false; clearTimeout(r.retryTimer); r.connecting = false; connectRoom(r); }
      return json(res, 200, { ok: true, keyTail: k.slice(-4) });
    }
    const room = rooms.get(normName(body.room));
    if (!room) return json(res, 404, { error: 'That overlay is not open. Open it first.' });

    if (p === '/api/retry') { if (isDemo(room.name)) return json(res, 400, { error: 'demo room' }); room.conn || connectRoom(room); return json(res, 200, { ok: true }); }
    // Fake events. On a public server they are only allowed in demo rooms, so nobody can fake gifts on a real overlay.
    if (p === '/api/mock') { if (!isDemo(room.name)) return json(res, 403, { error: 'demo rooms only' }); if (body.on === false) { clearInterval(room.mockTimer); room.mockTimer = null; setStatus(room, { state: 'idle', mock: false, message: '' }); } else startMock(room); return json(res, 200, { ok: true }); }
    if (p === '/api/test') {
      if (PUBLIC && !isDemo(room.name)) return json(res, 403, { error: 'test events are only allowed in demo rooms' });
      const nick = String(body.nickname || 'Tester').slice(0, 24), u = { userId: 'test_' + nick, nickname: nick, avatarUrl: 'mock:' + nick };
      if (body.kind === 'like') emit(room, { type: 'like', ...u, count: Math.min(500, Math.max(1, Number(body.count) || 20)) });
      else if (body.kind === 'follow') emit(room, { type: 'follow', ...u });
      else emit(room, { type: 'gift', ...u, giftId: String(body.giftId || 'test').slice(0, 30), giftName: String(body.giftName || 'Rose').slice(0, 30), coins: Math.max(0, Number(body.coins) || 0), count: Math.min(50, Math.max(1, Number(body.count) || 1)) });
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'unknown endpoint' });
  }

  if (p === '/overlay') { res.writeHead(302, { Location: '/overlay/' + url.search }); return res.end(); }
  if (p.startsWith('/overlay/')) return serveFile(res, ROOT_OVERLAY, p.slice('/overlay'.length));
  return serveFile(res, ROOT_SITE, p);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\nPort ${PORT} is already in use. Probably the painter is already running in another window: close that window, or start this one with a different port (PORT=3001).`);
  else console.error('\nServer error:', e.message);
  process.exit(1);
});
function openBrowser(u) {
  try {
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '""', u], { stdio: 'ignore', detached: true }).unref();
    else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [u], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  } catch {}
}
// A clean overlay window (no tabs or address bar) with sound allowed from the start. It uses its own browser profile because
// Chrome/Edge ignore start-up flags when the browser is already running.
function openOverlayWindow(url) {
  const win = process.platform === 'win32', mac = process.platform === 'darwin', env = process.env;
  const cands = process.env.BROWSER_EXE ? [process.env.BROWSER_EXE] : win ? [
    `${env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`, `${env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`, `${env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    `${env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`, `${env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
  ] : mac ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'] : ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'];
  const profile = path.join(env.LOCALAPPDATA || env.TMPDIR || '/tmp', 'PaintTheTiktokWindow');
  const flags = ['--autoplay-policy=no-user-gesture-required', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1000,640', `--app=${url}`];
  const tryNext = (i) => {
    if (i >= cands.length) { console.log('Could not find Chrome or Edge for the overlay window; opening it in your normal browser (click once to turn the sound on).'); return openBrowser(url); }
    const exe = cands[i];
    if ((win || mac) && !process.env.BROWSER_EXE && !fs.existsSync(exe)) return tryNext(i + 1);
    try { spawn(exe, flags, { stdio: 'ignore', detached: true }).on('error', () => tryNext(i + 1)).unref(); } catch { tryNext(i + 1); }
  };
  tryNext(0);
}
server.listen(PORT, HOST, () => {
  const base = `http://${PUBLIC ? 'localhost' : '127.0.0.1'}:${PORT}`;
  console.log(`PaintTheTiktok ${PUBLIC ? '(public mode)' : '(local mode)'} listening on ${HOST}:${PORT}`);
  console.log(`Website:  ${base}`);
  const name = normName(args.find((a) => !a.startsWith('--')));
  if (name) { createRoom(name); console.log(`Overlay for @${name}:  ${base}/overlay/?u=${name}`); }
  if (args.includes('--open')) openBrowser(name ? `${base}/?u=${name}` : base);
  if (args.includes('--window') && name) openOverlayWindow(`${base}/overlay/?u=${name}&mode=windows`);
  if (args.includes('--mock')) { const r = createRoom('demo-local'); if (r) { startMock(r); console.log(`Demo overlay:  ${base}/overlay/?u=demo-local`); } }
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { for (const r of [...rooms.values()]) closeRoom(r); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
