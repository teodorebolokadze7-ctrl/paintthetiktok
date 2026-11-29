// Run: node test-queue.cjs
const assert = require('node:assert/strict');
const { createQueue } = require('./overlay/queue.js');

const cfg = { joinMaxCoins: 1, coinsPerPlace: 1, goNextAtCoins: 100 };
const rain = { atCoins: 199 };
const gift = (id, coins, count = 1) => ({ userId: id, nickname: id, coins, count });
const names = (q) => q.list().map((e) => e.userId).join(',');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('Rose joins the line', () => {
  const q = createQueue(cfg, rain);
  const r = q.handleGift(gift('a', 1));
  assert.equal(r.events[0].type, 'joined'); assert.equal(r.events[0].position, 1);
});
t('Heart Me (1 coin) behaves the same as Rose', () => {
  const q = createQueue(cfg, rain);
  q.handleGift(gift('a', 1));
  assert.equal(q.handleGift(gift('b', 1)).events[0].position, 2);
});
t('Rose / Heart Me from someone already in line does nothing', () => {
  const q = createQueue(cfg, rain);
  q.handleGift(gift('a', 1)); q.handleGift(gift('b', 1));
  const r = q.handleGift(gift('b', 1));
  assert.equal(r.events[0].type, 'ignored'); assert.equal(r.events[0].position, 2);
  assert.equal(names(q), 'a,b');
});
t('Rosa (10) skips 10 places when already in line', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 15; i++) q.handleGift(gift('u' + i, 1));
  const r = q.handleGift(gift('u14', 10)); // was #15
  assert.equal(r.events[0].from, 15); assert.equal(r.events[0].to, 5);
  assert.equal(q.list()[4].userId, 'u14');
  assert.equal(q.size(), 15);
});
t('Rosa from someone not in line joins at the back then skips 10', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 15; i++) q.handleGift(gift('u' + i, 1));
  const r = q.handleGift(gift('new', 10)); // joins as #16 -> #6
  assert.equal(r.events[0].joined, true); assert.equal(r.events[0].to, 6);
  assert.equal(q.size(), 16);
});
t('Rosa never skips past the front', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 3; i++) q.handleGift(gift('u' + i, 1));
  const r = q.handleGift(gift('u2', 10));
  assert.equal(r.events[0].to, 1); assert.equal(names(q), 'u2,u0,u1');
});
t('Rosa combo x3 skips 30', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 40; i++) q.handleGift(gift('u' + i, 1));
  assert.equal(q.handleGift(gift('u39', 10, 3)).events[0].to, 10);
});
t('Finger Heart (5) skips 5', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 8; i++) q.handleGift(gift('u' + i, 1));
  assert.equal(q.handleGift(gift('u7', 5)).events[0].to, 3);
});
t('100+ coins goes straight to the front', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 30; i++) q.handleGift(gift('u' + i, 1));
  const r = q.handleGift(gift('u29', 100));
  assert.equal(r.events[0].to, 1); assert.equal(r.events[0].toFront, true); assert.equal(r.rain, false);
});
t('199+ coins asks for color rain', () => {
  const q = createQueue(cfg, rain);
  assert.equal(q.handleGift(gift('a', 199)).rain, true);
  assert.equal(q.handleGift(gift('b', 198)).rain, false);
});
t('zero-coin / missing user gifts are ignored', () => {
  const q = createQueue(cfg, rain);
  assert.equal(q.handleGift(gift('a', 0)).events.length, 0);
  assert.equal(q.handleGift({ coins: 5 }).events.length, 0);
  assert.equal(q.size(), 0);
});
t('next() takes people in order; once finished they can join again', () => {
  const q = createQueue(cfg, rain);
  q.handleGift(gift('a', 1)); q.handleGift(gift('b', 1));
  assert.equal(q.next().userId, 'a');
  q.done();
  assert.equal(q.handleGift(gift('a', 1)).events[0].type, 'joined');
  assert.equal(names(q), 'b,a');
});
t('the person being painted counts as #1: Rose/Heart Me does nothing for them', () => {
  const q = createQueue(cfg, rain);
  q.handleGift(gift('a', 1)); q.handleGift(gift('b', 1)); q.next();
  const ev = q.handleGift(gift('a', 1)).events[0];
  assert.equal(ev.type, 'ignored'); assert.equal(ev.current, true); assert.equal(ev.position, 0);
  assert.equal(names(q), 'b');
});
t('a Rosa from the person being painted queues a second portrait', () => {
  const q = createQueue(cfg, rain);
  q.handleGift(gift('a', 1)); q.next(); q.handleGift(gift('b', 1)); q.handleGift(gift('c', 1));
  assert.equal(q.handleGift(gift('a', 10)).events[0].type, 'moved');
  assert.equal(names(q), 'a,b,c');
});
t('the person being painted is outside the numbered line: #10 sends a Rosa (skip 10) and becomes #1', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 11; i++) q.handleGift(gift('u' + i, 1));
  q.next();                                          // u0 is being painted (special spot); u1..u10 wait as #1..#10
  assert.equal(q.list().findIndex((e) => e.userId === 'u10') + 1, 10);        // u10 is #10
  const ev = q.handleGift(gift('u10', 10)).events[0];
  assert.equal(ev.to, 1);                            // now #1 = next up
  assert.equal(q.list()[0].userId, 'u10');
  assert.equal(q.current().userId, 'u0');            // the person being painted is untouched
});
t('a Galaxy cannot cut in front of a Universe, but a Universe goes ahead of a Galaxy', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 5; i++) q.handleGift(gift('u' + i, 1));
  q.handleGift(gift('uni', 34999)); q.handleGift(gift('gal', 1000));
  assert.equal(names(q), 'uni,gal,u0,u1,u2,u3,u4');
  q.handleGift(gift('uni2', 34999));
  assert.equal(names(q).split(',').slice(0, 3).join(','), 'uni,uni2,gal');
});
t('two Galaxies stay first-come-first-served', () => {
  const q = createQueue(cfg, rain);
  q.handleGift(gift('a', 1)); q.handleGift(gift('g1', 1000)); q.handleGift(gift('g2', 1000));
  assert.equal(names(q), 'g1,g2,a');
});
t('a Rosa skip cannot pass people who already jumped to the front', () => {
  const q = createQueue(cfg, rain);
  for (let i = 0; i < 12; i++) q.handleGift(gift('u' + i, 1));
  q.handleGift(gift('vip', 1000));
  q.handleGift(gift('u11', 10, 3));          // skip 30: would reach the very front, but must stop behind vip
  assert.equal(q.list()[0].userId, 'vip'); assert.equal(q.list()[1].userId, 'u11');
});
t('free join (follow) joins once, then is ignored', () => {
  const q = createQueue(cfg, rain);
  assert.equal(q.join({ userId: 'f', nickname: 'f' }).events[0].type, 'joined');
  assert.equal(q.join({ userId: 'f', nickname: 'f' }).events[0].type, 'ignored');
});
console.log(`\n${n} tests passed`);
