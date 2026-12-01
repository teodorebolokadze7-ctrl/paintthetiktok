// Everything you are likely to want to tweak lives here.
window.CONFIG = {
  // Seconds to paint one portrait at normal speed.
  paintSeconds: 24,

  // Before drawing, the painter studies the photo this long (0 = no thinking).
  thinkSeconds: 4,
  thinkLines: ["Tu-tu-tu-tu\u2026", "Tututututu\u2026"],   // while he studies the photo he just babbles (no words)

  // Sound. Everything is generated in the browser (no files). Add ?sound=0 / ?music=0 / ?sfx=0 to the overlay address to switch parts off,
  // and press M in the overlay window to mute/unmute.
  sound: { music: true, sfx: true, babble: true, musicVolume: 0.6, sfxVolume: 1 },

  // The line. Coin values are the gift's coin price.
  line: {
    joinMaxCoins: 1,      // gifts worth <= this JOIN the line (Rose, Heart Me, TikTok...). Already in line => does nothing.
    coinsPerPlace: 1,     // bigger gifts skip this many places per coin (Rosa 10 coins = skip 10)
    goNextAtCoins: 100,   // gifts worth >= this jump straight to the front
  },

  // Silly moment: now and then the painter pauses mid-stroke, dips the brush in the paint, then carries on.
  dip: { everySeconds: [7, 14], seconds: 2.4 },

  // COLOR RAIN: painter paints faster for a while.
  rain: {
    atCoins: 199,         // gifts worth >= this trigger it
    seconds: 15,          // how long one rain lasts (more gifts extend it)
    maxSeconds: 60,
    speed: 2.5,           // painting speed multiplier while it rains
  },

  // BIG GIFTS (checked highest first). On top of "go to the front" and COLOR RAIN, these give the
  // viewer a longer rain, a golden frame, and a painting that stays in the sky longer and returns more often.
  // Prices differ between price lists (Universe is quoted at 34,999 and 44,999), so use thresholds, not exact values.
  big: [
    { atCoins: 30000, label: 'UNIVERSE!', icon: '\u{1FA90}', rainSeconds: 60, hangSeconds: 120, night: true },  // Universe
    { atCoins: 1000,  label: 'GALAXY!',   icon: '\u{1F30C}', rainSeconds: 30, hangSeconds: 45,  night: false }, // Galaxy, Lion, ...
  ],

  // LIKES fill the rainbow bar at the top; when it is full it triggers COLOR RAIN (painter speeds up).
  likes: {
    perRain: 50,          // likes needed to fill the bar
  },

  // FOLLOWS: painter waves and says thank you, hearts burst.
  follow: {
    joinsLine: false,     // true = a new follow also puts the viewer in line (like a Rose)
  },

  // Finished paintings: rip off, swing in the sky, and come back now and then.
  hang: {
    freshSeconds: 12,                 // how long a just-finished painting swings
    galleryEverySeconds: [14, 35],    // old paintings drop in at random gaps between these
    gallerySeconds: 8,
    maxGallery: 40,                   // how many past paintings are remembered
  },

  // What the painter says when nobody is in line.
  idleLines: ["Send a \u{1F339} Rose and I'll paint you!"],
  // Small sign near the top.
  legend: "\u{1F339} Rose / Heart Me = join the line · Rosa = skip 10",
  maxShown: 6,           // waiting people drawn in the line (the rest shown as +N more)

  // Gift price fixes. Keys are TikTok gift IDs (see the bridge console output) or lowercase names.
  // The overlay uses the price the bridge reports; these only override / fill gaps.
  giftCoinsById: {},
  giftCoinsByName: { "rose": 1, "heart me": 1, "rosa": 10 },
};
