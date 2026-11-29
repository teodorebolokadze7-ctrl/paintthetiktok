// Run: node test-server.mjs   (starts its own server on a spare port, no TikTok needed)
import { spawn } from 'node:child_process';
import http from 'node:http';
import assert from 'node:assert/strict';

const PORT = 3100 + Math.floor(Math.random() * 500);
const env = { ...process.env, PORT: String(PORT), PUBLIC: '1', HOST: '127.0.0.1', MAX_ROOMS: '4', IDLE_MINUTES: '0.03', RETRY_SECONDS: '1' };
const srv = spawn(process.execPath, ['bridge.js'], { env, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = `http://127.0.0.1:${PORT}`;
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

// minimal SSE reader
function sse(u) {
  const events = []; let req;
  const ready = new Promise((resolve) => {
    req = http.get(`${base}/events?u=${u}`, (res) => { res.setEncoding('utf8'); let buf = ''; res.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const m = chunk.split('\n').find((l) => l.startsWith('data: ')); if (m) events.push(JSON.parse(m.slice(6))); } }); resolve(res); });
    req.on('error', () => resolve(null));
  });
  return { events, ready, close: () => req.destroy() };
}

try {
  for (let i = 0; i < 40; i++) { try { await fetch(base + '/healthz'); break; } catch { await sleep(100); } }
  await t('website, overlay and health check are served', async () => {
    for (const p of ['/', '/overlay/', '/overlay/config.js', '/healthz']) assert.equal((await fetch(base + p)).status, 200, p);
  });
  await t('path traversal is blocked', async () => {
    const r = await new Promise((res) => http.get({ host: '127.0.0.1', port: PORT, path: '/overlay/../bridge.js' }, res));
    assert.equal(r.statusCode, 404); r.resume();
  });
  await t('overlay without ?u= on /events is rejected', async () => { assert.equal((await fetch(base + '/events')).status, 400); });

  let demo;
  await t('demo room: fake events are delivered only to that room', async () => {
    demo = sse('demo-aaa'); const other = sse('demo-bbb'); await demo.ready; await other.ready;
    assert.equal((await post('/api/test', { room: 'demo-aaa', kind: 'gift', nickname: 'Zed', giftName: 'Rosa', coins: 10 })).status, 200);
    await sleep(200);
    assert.ok(demo.events.some((e) => e.type === 'gift' && e.nickname === 'Zed'));
    assert.ok(!other.events.some((e) => e.type === 'gift'));
    other.close();
  });
  await t('auto fake viewers can be switched on and off in a demo room', async () => {
    assert.equal((await post('/api/mock', { room: 'demo-aaa', on: true })).status, 200); await sleep(2800);
    assert.ok(demo.events.some((e) => e.type === 'status' && e.mock));
    assert.equal((await post('/api/mock', { room: 'demo-aaa', on: false })).status, 200);
  });
  await t('on a public server nobody can fake events in a real overlay', async () => {
    const real = sse('somebody'); await real.ready; await sleep(300);
    assert.equal((await post('/api/test', { room: 'somebody', kind: 'gift', giftName: 'Galaxy', coins: 1000 })).status, 403);
    assert.equal((await post('/api/mock', { room: 'somebody', on: true })).status, 403);
    real.close();
  });
  await t('real room reports a clear status (library is not installed in this test environment)', async () => {
    const real = sse('somebody2'); await real.ready; await sleep(500);
    const st = real.events.filter((e) => e.type === 'status').pop();
    assert.equal(st.state, 'error'); assert.match(st.message, /tiktok-live-connector/);
    real.close();
  });
  await t('a hosted server refuses to change the key from the page', async () => { assert.equal((await post('/api/key', { key: 'abcdefgh' })).status, 403); });
  await t('POST needs JSON and the same origin', async () => {
    assert.equal((await fetch(base + '/api/test', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 415);
    assert.equal((await post('/api/test', { room: 'demo-aaa' }, { Origin: 'http://evil.example' })).status, 403);
  });
  await t('avatar proxy only talks to TikTok image hosts', async () => {
    assert.equal((await fetch(base + '/avatar?u=' + encodeURIComponent('https://example.com/a.png'))).status, 403);
    assert.equal((await fetch(base + '/avatar?u=' + encodeURIComponent('http://127.0.0.1:1/'))).status, 403);
  });
  await t('room limit protects the server (MAX_ROOMS=4)', async () => {
    const open = []; for (const n2 of ['demo-c1', 'demo-c2', 'demo-c3']) { const s = sse(n2); await s.ready; open.push(s); }
    const full = sse('demo-c4'); await full.ready; await sleep(300);
    const st = full.events.find((e) => e.type === 'status');
    assert.ok(st && st.state === 'error' && /full/.test(st.message), JSON.stringify(full.events));
    [...open, full].forEach((s) => s.close());
  });
  await t('idle rooms are closed after nobody is watching', async () => {
    demo.close(); await sleep(3500);
    const h = await (await fetch(base + '/healthz')).json();
    assert.equal(h.rooms, 0, 'rooms left open: ' + h.rooms);
  });
  console.log(`\n${n} server tests passed`);
} catch (e) { console.error('FAILED:', e.message); process.exitCode = 1; }
finally { srv.kill(); }
