/* Sound for the painter overlay. No audio files: every sound is generated with the Web Audio API.
   createSound(ctx, destination, options) -> { babble, sfx, brush, setRain, startMusic, renderMusic, ... }  */
(function () {
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* A little spoken "sentence" of syllables: words of 1-4 blips, short pauses between words; "!" is quick and high,
     "?" rises at the end, "..." slows and falls. The same plan drives the sound AND his mouth, so they match. */
  const PENTA = [0, 2, 4, 7, 9, 12, 14];
  function talkPlan(text) {
    const raw = String(text || '').trim(), words = raw.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    const excl = raw.indexOf('!') >= 0, q = /\?\s*$/.test(raw), dots = /(\u2026|\.\.\.)\s*$/.test(raw);
    const gap = excl ? 0.056 : dots ? 0.08 : 0.064, out = [];
    let t = 0, step = 3;
    for (let wi = 0; wi < words.length && t < 1.7; wi++) {
      const letters = words[wi].replace(/[^\p{L}\p{N}]/gu, '').length, n = Math.max(1, Math.min(4, Math.round(letters / 3))), lastWord = wi === words.length - 1;
      for (let i = 0; i < n; i++) {
        step = Math.max(0, Math.min(PENTA.length - 1, step + (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.7 ? 1 : 2)));
        let m = 69 + (excl ? 3 : 0) + PENTA[step];
        if (lastWord && q) m += (i + 1) * 1.5; else if (lastWord && dots) m -= (i + 1) * 1.2;
        out.push({ t, len: gap * 0.85, amp: (wi === 0 && i === 0 ? 1 : 0.55 + Math.random() * 0.4), m });
        t += gap;
      }
      t += gap * 0.55;   // tiny pause between words
    }
    return out;
  }
  window.talkPlan = talkPlan;

  function createSound(ctx, dest, opt) {
    opt = Object.assign({ music: true, sfx: true, babble: true, musicVolume: 0.6, sfxVolume: 1 }, opt || {});
    // master -> gentle compressor (so a burst of gifts never clips) -> output
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(dest);
    const master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp);
    const musicBus = ctx.createGain(); musicBus.gain.value = opt.music ? opt.musicVolume * 0.5 : 0; musicBus.connect(master);
    const sfxBus = ctx.createGain(); sfxBus.gain.value = opt.sfx ? opt.sfxVolume : 0; sfxBus.connect(master);

    const noiseBuf = (() => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    const live = () => opt.force || ctx.state === 'running';   // do not queue sounds while the browser is blocking audio

    /* ----- building blocks ----- */
    function tone(f, t, dur, o) {   // one note: oscillator with a quick attack and exponential decay
      o = o || {};
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      if (o.detune) osc.detune.value = o.detune;
      const v = o.vol == null ? 0.3 : o.vol, a = o.attack || 0.006;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, dur));
      osc.connect(g); g.connect(o.out || sfxBus); osc.start(t); osc.stop(t + dur + 0.05);
      return g;
    }
    function noise(t, dur, o) {   // filtered noise burst
      o = o || {};
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuf; src.loop = true; f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.f0 || 1500, t);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
      const v = o.vol == null ? 0.2 : o.vol;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.attack || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(o.out || sfxBus); src.start(t, Math.random()); src.stop(t + dur + 0.05);
      return g;
    }

    /* ----- the painter's voice: "tu-tu-tu-tu" ----- */
    function babble(textOrPlan) {
      const plan = Array.isArray(textOrPlan) ? textOrPlan : talkPlan(textOrPlan);
      if (!opt.babble || !live()) return plan;
      const now = ctx.currentTime + 0.02;
      for (const b of plan) {
        const f = mtof(b.m), t = now + b.t;
        tone(f * 1.04, t, 0.05, { type: 'triangle', vol: 0.12 + 0.12 * b.amp, to: f * 0.96, attack: 0.004 });   // the "u"
        noise(t, 0.012, { type: 'highpass', f0: 3500, vol: 0.04 + 0.05 * b.amp, attack: 0.002 });               // the "t"
      }
      return plan;
    }

    /* ----- sound effects ----- */
    const lastAt = {};
    const limit = (k, ms) => { const n = ctx.currentTime * 1000; if (lastAt[k] != null && n - lastAt[k] < ms) return true; lastAt[k] = n; return false; };
    const arp = (notes, t, gap, o) => notes.forEach((m, i) => tone(mtof(m), t + i * gap, o.len || 0.35, Object.assign({}, o, { vol: (o.vol || 0.25) * (1 - i * 0.06) })));
    const FX = {
      pling(t) { tone(mtof(84), t, 0.55, { vol: 0.28 }); tone(mtof(96), t, 0.3, { vol: 0.08 }); },                        // Rose
      join(t) { tone(380, t, 0.09, { to: 820, vol: 0.25 }); tone(mtof(91), t + 0.08, 0.35, { vol: 0.14 }); },              // joined the line
      skip(t) { tone(300, t, 0.22, { to: 1500, vol: 0.18, type: 'triangle' }); arp([84, 88, 91, 96], t + 0.18, 0.055, { vol: 0.2, len: 0.4 }); },
      front(t) { noise(t, 0.5, { f0: 400, f1: 3500, q: 0.8, vol: 0.22 }); arp([72, 76, 79, 84, 88], t + 0.1, 0.07, { vol: 0.22, type: 'triangle', len: 0.45 }); },
      boop(t) { tone(340, t, 0.14, { to: 250, vol: 0.28, type: 'triangle' }); tone(250, t + 0.13, 0.22, { to: 170, vol: 0.28, type: 'triangle' }); },   // "already in line"
      gift(t) { tone(mtof(79), t, 0.3, { vol: 0.2 }); tone(mtof(86), t + 0.07, 0.5, { vol: 0.24 }); tone(mtof(91), t + 0.14, 0.6, { vol: 0.14 }); },
      big(t) {   // Galaxy: fanfare with a sparkle
        noise(t, 0.9, { f0: 300, f1: 5000, q: 0.7, vol: 0.2, attack: 0.3 });
        [[60, 0], [64, 0.0], [67, 0.0], [72, 0.28], [76, 0.28], [79, 0.28], [84, 0.56], [88, 0.56], [91, 0.56]].forEach(([m, d], i) => tone(mtof(m), t + d, d === 0.56 ? 1.3 : 0.4, { type: 'sawtooth', vol: 0.07, attack: 0.02 }));
        for (let i = 0; i < 12; i++) tone(mtof(rnd(88, 100)), t + 0.6 + i * 0.07, 0.3, { vol: 0.1 });
      },
      huge(t) {   // Universe: slow rising swell, big chord, shower of stars
        noise(t, 1.8, { f0: 150, f1: 7000, q: 0.6, vol: 0.25, attack: 1.0 });
        tone(80, t, 1.8, { to: 320, type: 'sawtooth', vol: 0.1, attack: 0.9 });
        [60, 67, 72, 76, 79, 84].forEach((m) => tone(mtof(m), t + 1.1, 2.2, { type: 'triangle', vol: 0.12, attack: 0.03 }));
        for (let i = 0; i < 26; i++) tone(mtof(rnd(84, 104)), t + 1.1 + i * 0.075, 0.35, { vol: 0.09 });
      },
      pop(t) { tone(rnd(520, 640), t, 0.05, { to: rnd(900, 1100), vol: 0.14 }); },                                      // likes
      chime(t) { tone(mtof(88), t, 0.5, { vol: 0.2 }); tone(mtof(93), t + 0.13, 0.7, { vol: 0.22 }); tone(mtof(100), t + 0.13, 0.4, { vol: 0.06 }); },   // follow
      dip(t) {   // brush into the paint: two bloops and a splash
        tone(700, t, 0.12, { to: 220, vol: 0.28 }); tone(260, t + 0.16, 0.14, { to: 760, vol: 0.28 }); tone(640, t + 0.34, 0.1, { to: 260, vol: 0.2 });
        noise(t, 0.25, { type: 'lowpass', f0: 2400, f1: 500, vol: 0.12 });
      },
      rip(t) {   // paper torn off the easel
        const g = noise(t, 0.55, { f0: 3000, f1: 800, q: 0.9, vol: 0.001, attack: 0.001 }).gain;
        g.cancelScheduledValues(t); g.setValueAtTime(0.0001, t);
        for (let i = 0; i < 28; i++) g.linearRampToValueAtTime(rnd(0.05, 0.32), t + i * 0.019);
        g.exponentialRampToValueAtTime(0.0001, t + 0.58);
      },
      whoosh(t) { noise(t, 0.8, { f0: 350, f1: 1900, q: 0.7, vol: 0.2, attack: 0.3 }); },
      tada(t) { arp([72, 76, 79], t, 0.1, { vol: 0.22, type: 'triangle', len: 0.2 }); [72, 76, 79, 84].forEach((m) => tone(mtof(m), t + 0.34, 1.0, { type: 'triangle', vol: 0.15 })); tone(mtof(96), t + 0.34, 0.6, { vol: 0.07 }); },
      raspberry(t) {   // pbbbbt
        const g = noise(t, 0.55, { type: 'lowpass', f0: 900, vol: 0.001, q: 2 }).gain; g.cancelScheduledValues(t); g.setValueAtTime(0.0001, t);
        for (let i = 0; i < 24; i++) g.linearRampToValueAtTime(i % 2 ? 0.05 : 0.3, t + i * 0.022);
        g.exponentialRampToValueAtTime(0.0001, t + 0.58);
        tone(110, t, 0.5, { to: 85, type: 'sawtooth', vol: 0.05 });
      },
      smack(t) { tone(1000, t, 0.06, { to: 260, vol: 0.3 }); noise(t, 0.04, { type: 'highpass', f0: 4000, vol: 0.12 }); tone(mtof(96), t + 0.08, 0.2, { vol: 0.06 }); },
      wobble(t) {   // dizzy: wobbly falling whistle
        const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
        o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(320, t + 1.1); l.frequency.value = 9; lg.gain.value = 50; l.connect(lg); lg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
        o.connect(g); g.connect(sfxBus); o.start(t); l.start(t); o.stop(t + 1.2); l.stop(t + 1.2);
      },
      pfft(t) { noise(t, 0.25, { f0: 3000, f1: 1200, q: 1, vol: 0.2, attack: 0.005 }); tone(500, t, 0.18, { to: 150, vol: 0.12, type: 'triangle' }); },
      squeak(t) { tone(1400, t, 0.1, { to: 2200, vol: 0.12 }); tone(1800, t + 0.12, 0.1, { to: 1200, vol: 0.1 }); },
      boing(t) { tone(180, t, 0.28, { to: 640, vol: 0.3, type: 'triangle' }); tone(360, t + 0.02, 0.26, { to: 1100, vol: 0.1 }); },   // a hop
      gasp(t) { noise(t, 0.18, { f0: 1200, f1: 3200, q: 1.4, vol: 0.16, attack: 0.05 }); tone(700, t + 0.1, 0.12, { to: 1250, vol: 0.18 }); },   // surprise
      applause(t) { for (let i = 0; i < 26; i++) noise(t + i * 0.035 + rnd(0, 0.03), 0.04, { f0: rnd(1800, 4200), q: 0.8, vol: rnd(0.04, 0.11), attack: 0.002 }); },
      chirp(t) { const f = rnd(2600, 3600); [0, 0.09, 0.2].slice(0, 2 + ((Math.random() * 2) | 0)).forEach((d, i) => tone(f * (1 + i * 0.12), t + d, 0.07, { to: f * rnd(1.2, 1.5), vol: 0.07 })); },
      thunk(t) { tone(140, t, 0.16, { to: 60, vol: 0.4 }); noise(t, 0.05, { f0: 900, vol: 0.1 }); },
      rain(t) { noise(t, 1.1, { f0: 900, f1: 6000, q: 0.6, vol: 0.14, attack: 0.5 }); arp([72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96], t, 0.06, { vol: 0.2, len: 0.35 }); },
    };
    /* ----- your own sound files: when a file is set for a name it is played instead of the generated sound ----- */
    const samples = {};
    function playSample(name) {
      const sm = samples[name], src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = sm.buf; if (sm.rate && sm.rate !== 1) src.playbackRate.value = sm.rate * (1 + rnd(-0.03, 0.03));
      g.gain.value = sm.gain == null ? 1 : sm.gain; src.connect(g); g.connect(sfxBus); src.start();
    }
    async function loadSamples(map, base) {
      let n = 0;
      for (const [name, v] of Object.entries(map || {})) {
        const spec = typeof v === 'string' ? { url: v } : v || {};
        try {
          const r = await fetch((base || '') + spec.url); if (!r.ok) continue;
          const buf = await ctx.decodeAudioData(await r.arrayBuffer());
          if (name === 'music') {   // a music file replaces the generated waltz
            clearInterval(timer); timer = 1; const src = ctx.createBufferSource(), g = ctx.createGain();
            src.buffer = buf; src.loop = true; g.gain.value = spec.gain == null ? 1 : spec.gain; src.connect(g); g.connect(musicBus); src.start(); n++; continue;
          }
          samples[name] = { buf, gain: spec.gain, rate: spec.rate }; n++;
        } catch (e) { console.warn('sound file not loaded:', name, e && e.message); }
      }
      return n;
    }
    function sfx(name, arg) {
      if (!opt.sfx || !live()) return;
      if (samples[name]) { if (name === 'pop' && limit('pop', 70)) return; playSample(name); return; }
      if (!FX[name]) return;
      if (name === 'pop' && limit('pop', 70)) return;
      if (name === 'boop' && limit('boop', 400)) return;
      if (name === 'boing' && limit('boing', 250)) return;
      FX[name](ctx.currentTime + 0.01, arg);
    }

    /* ----- brush scratching while painting ----- */
    let brushG = null;
    function brush(level) {
      if (!opt.sfx || !live()) return;
      if (!brushG) {
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
        brushG = ctx.createGain(); brushG.gain.value = 0;
        src.buffer = noiseBuf; src.loop = true; f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.9; f2.type = 'highpass'; f2.frequency.value = 900;
        src.connect(f); f.connect(f2); f2.connect(brushG); brushG.connect(sfxBus); src.start();
      }
      brushG.gain.setTargetAtTime(level > 0 ? 0.035 + Math.min(1, level) * 0.04 + Math.random() * 0.02 : 0, ctx.currentTime, 0.06);
    }

    /* ----- background music: an original little waltz, 16 bars, loops ----- */
    const CH = { C: [55, 60, 64], Am: [57, 60, 64], Dm: [57, 62, 65], Em: [55, 59, 64], F: [57, 60, 65], G: [55, 59, 62] };
    const BASS = { C: 48, Am: 45, Dm: 50, Em: 52, F: 41, G: 43 };
    const BARS = [
      ['C', [[0, 76, 1], [1, 79, 1], [2, 76, 1]]], ['Am', [[0, 81, 1.5], [1.5, 79, 0.5], [2, 76, 1]]], ['F', [[0, 77, 1], [1, 81, 1], [2, 77, 1]]], ['G', [[0, 79, 2], [2, 74, 1]]],
      ['C', [[0, 76, 1], [1, 79, 1], [2, 84, 1]]], ['Am', [[0, 81, 1.5], [1.5, 79, 0.5], [2, 76, 1]]], ['Dm', [[0, 74, 1], [1, 77, 1], [2, 81, 1]]], ['G', [[0, 79, 2], [2, 71, 1]]],
      ['C', [[0, 72, 1], [1, 76, 1], [2, 79, 1]]], ['Em', [[0, 83, 1.5], [1.5, 79, 0.5], [2, 76, 1]]], ['F', [[0, 77, 1], [1, 72, 1], [2, 77, 1]]], ['G', [[0, 79, 1], [1, 83, 1], [2, 74, 1]]],
      ['F', [[0, 81, 1], [1, 77, 1], [2, 72, 1]]], ['G', [[0, 74, 1], [1, 79, 1], [2, 83, 1]]], ['C', [[0, 84, 2], [2, 79, 1]]], ['C', [[0, 76, 1], [1, 72, 1]]],
    ];
    let bar = 0, barT = null, rain = false, timer = 0;
    const beatLen = () => 60 / (rain ? 168 : 138);
    function playBar(i, t) {
      const [ch, mel] = BARS[i % BARS.length], B = beatLen();
      tone(mtof(BASS[ch]), t, B * 0.9, { type: 'triangle', vol: 0.5, out: musicBus });                               // oom
      for (const b of [1, 2]) {                                                                                            // pah pah
        CH[ch].forEach((m) => tone(mtof(m), t + b * B, B * 0.45, { type: 'triangle', vol: 0.16, out: musicBus }));
        noise(t + b * B, 0.05, { type: 'highpass', f0: 6000, vol: 0.05, out: musicBus });
      }
      for (const [b, m, len] of mel) {                                                                                     // tune
        const d = Math.max(0.2, len * B * 0.95);
        tone(mtof(m), t + b * B, d, { type: 'triangle', vol: 0.38, out: musicBus, attack: 0.012 });
        tone(mtof(m + 12), t + b * B, d * 0.6, { type: 'sine', vol: 0.07, out: musicBus });
        if (rain) tone(mtof(m + 12), t + b * B + B * 0.5, d * 0.4, { type: 'sine', vol: 0.1, out: musicBus });               // extra sparkle during Color Rain
      }
    }
    function pump(until) {
      if (barT == null) barT = ctx.currentTime + 0.1;
      while (barT < until) { playBar(bar, barT); barT += 3 * beatLen(); bar = (bar + 1) % BARS.length; }
    }
    function startMusic() {
      if (!opt.music || timer) return;
      pump(ctx.currentTime + 0.6);
      timer = setInterval(() => { if (ctx.state === 'running') { if (barT < ctx.currentTime) barT = ctx.currentTime + 0.05; pump(ctx.currentTime + 0.7); } }, 150);
    }
    function setVolumes(m, s) { musicBus.gain.value = m * 0.5; sfxBus.gain.value = s; }

    return {
      babble, sfx, brush, startMusic, setVolumes, loadSamples, _samples: samples,
      setRain(on) { rain = !!on; },
      stop() { clearInterval(timer); timer = 0; },
      // for tests / previews: schedule `seconds` of music (and nothing else) into an OfflineAudioContext
      renderMusic(seconds) { barT = 0.05; pump(seconds); },
      _fx: FX,
    };
  }
  window.createSound = createSound;
})();
