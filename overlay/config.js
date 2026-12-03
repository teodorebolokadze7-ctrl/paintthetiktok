// Everything you are likely to want to tweak lives here.
window.CONFIG = {
  sit: { chance: 0.35 },   // how often he sits on the stool to paint (0 = never, 1 = always)

  // Everything the painter says. Placeholders: {name} = the viewer, {color} = the paint colour. Add or remove lines freely.
  // He picks at random and does not repeat a line until he has used the whole pool.
  lines: {
    idle: ["Anyone want a portrait? 🌹", "A 🌹 Rose gets you in line!", "Heart Me = a spot in line 💗", "My easel is lonely…", "Who's next? Send a 🌹!", "Psst… a Rose and I'll paint you", "Fresh canvas, no customers!", "I paint faces. Yours? 🌹", "Rose = line. Rosa = skip 10!", "Free spot at the easel!", "Come sit for a portrait!", "These brushes are bored…", "Send 🌹 for a masterpiece!", "I never charge. Okay, a Rose.", "The paint is getting dry…", "Who wants to be famous? 🌹", "Step right up, step right up!", "I'm very good. Ask my mum.", "Roses are red, I'm waiting…", "Is anyone out there? 🌹", "Your face, my brush, a Rose!", "Don't be shy, send a 🌹!", "I'll make you look amazing!", "Tap that 🌹 Rose button!", "A blank canvas misses you", "Humming to myself… la la la", "Heart Me works too! 💗", "My beret needs a model!", "La la la… 🎨", "Next! Anyone? Next!", "Rosa skips ten places! 🌹", "I've got paint to burn!"],
    intro: ["Ah, {name}! Hold still!", "Hello {name}! Let's see…", "{name}, you're up!", "Welcome, {name}!", "Ooh, a new face!", "Ready, {name}?", "Smile, {name}!", "Time for {name}'s portrait!", "Here we go, {name}!", "{name}! My favourite model!", "Sit tight, {name}!", "Let me look at you…", "Ahh, {name}, nice choice!", "Brushes ready!", "Showtime!"],
    big: ["WOW! A masterpiece!", "A VIP! Best brush out!", "Fancy! Premium paint time!", "This one gets the good paint!", "Star treatment coming up!", "Golden portrait time!"],
    think: ["Hmm…", "Ooh… interesting…", "Aha!", "Hmmmm…", "Let me see…", "Hmm, what a photo!", "Studying…", "Ahh, I see!", "Okay okay okay…", "Mmm-hmm…", "Squinting…", "Very nice…", "I know what to do!", "Thinking thinking…", "Right, right…", "Oh! Colours!", "Hm hm hm…", "Where to start…", "Let me squint…", "Interesting, interesting…"],
    quips: ["Hold still!", "Ooh, nice!", "Looking good!", "Almost there…", "What a face!", "This is going great!", "Don't peek!", "Steady hand…", "A little here…", "And a little there…", "Art takes time!", "Whoops… nope, fine!", "I'm in the zone!", "Brush, don't fail me!", "Masterpiece loading…", "Ooh, that shade!", "Perfect!", "Chef's kiss! 🤌", "Mamma mia!", "Oh la la!", "Magnifique!", "Bellissimo!", "Painting is hard, ok?", "Nobody breathe!", "Just one more stroke…", "Is it dry yet?", "Smooth strokes…", "Ahh, the colours!", "Please don't move!", "I love my job!", "Beret on, genius on!", "I might frame this one", "Not bad, not bad…", "Even I'm impressed!", "Wow, I'm good!", "Shading, shading…", "My best one yet!", "Dot, dot, swoosh!", "Painting with feeling!", "Trust the process!", "Lines first, colour later!", "Artists never rush!", "Colour me impressed!", "That was on purpose!", "Swish, swish, swish!"],
    dip: ["Need more {color}!", "Mmm, {color}!", "A little {color}…", "Dip dip dip!", "{color}, my old friend!", "Ooh, fresh {color}!", "Gotta get some {color}!", "More {color}, please!", "Loading {color}…", "Back for {color}!", "{color} time!", "Dunk! Swirl! {color}!"],
    done: ["Done!", "Ta-da!", "Finished!", "Voilà!", "All done, {name}!", "Look at that!", "Fresh off the easel!", "{name}, you look great!", "Another masterpiece!", "Signed, sealed, painted!", "Beautiful, if I say so!", "Hot off the brush!", "Ahh, finally!", "Gorgeous, {name}!"],
    follow: ["Thank you, {name}!", "{name} followed! Yay!", "A new friend: {name}!", "Welcome to the family, {name}!", "{name}, you're the best!", "Aww, thanks {name}!", "You're a star, {name}!", "Hello new friend, {name}!", "{name} joined the art club!", "Thanks for following, {name}!", "My heart! Thank you, {name}!", "Merci, {name}!", "Grazie, {name}!", "Hooray for {name}!", "{name}, you made my day!"],
    rain: ["COLOR RAIN! Paint faster!", "Rainbow time!", "It's raining paint!", "Faster, faster!", "Wheee, colours!", "Paint is falling!", "My brush is on fire!", "Speed painting!", "Rainbow rush!", "Umbrella? No! Brush!", "Colour storm!", "Splash splash!"],
    rip: ["Rip! Off it goes!", "Whee, fly away!", "Hang it high!", "To the sky!", "Up, up and away!", "Swing, little painting!", "Gallery time!", "Off to the sky gallery!", "Rrrrip!", "Look at it swing!"],
    sit: ["Time to sit down!", "My legs are tired…", "Ahh, comfy stool!", "Sitting down on the job!", "Let me get comfy…", "Stool time!", "Painting from my throne!", "Seat, don't fail me!"],
    stand: ["Up we go!", "Back on my feet!", "Stretch time!", "Whew, standing again!", "Legs, wake up!", "Up, up, up!"],
    gift10: ["Ooh, a {gift}! Thank you, {name}!", "{name} is fancy!", "Skipping ahead, {name}!", "A {gift}? You spoil me!", "Look at {name}, living large!", "{name}, you're on a roll!", "Ooh la la, {gift}!", "Big spender {name}!", "Thanks {name}, mwah!", "That's the good stuff, {name}!"],
    gift100: ["WOW {name}! A {gift}?!", "{name}, you shouldn't have!", "Is it my birthday?!", "{name} is rich! Hooray!", "That's a lot of coins, {name}!", "Fancy fancy {name}!", "Oh my goodness, {name}!", "{name}, I'm blushing!", "Sparkly! Thank you, {name}!", "You treat me too well, {name}!", "Look at this big spender!", "Cha-ching! Thanks, {name}!", "{name}, are you a king?!", "I'm going to frame this one!"],
    gift1000: ["A GALAXY?! {name}!!", "{name}, you're out of this world!", "Stars! So many stars!", "I can't believe it, {name}!", "Best day EVER, {name}!", "{name} is a legend!", "I need to sit down… thanks {name}!", "My beret just flew off!", "Royalty! {name} is royalty!", "{name}, I love you!", "Galaxy! Galaxy! Galaxy!", "Somebody call my mum!", "I'm painting you in gold, {name}!", "Is this real life, {name}?!"],
    gift10000: ["THE UNIVERSE?! {name}!!!", "I'm speechless! Almost.", "{name}, you broke my brain!", "Everyone bow to {name}!", "I'll paint you a thousand times!", "{name} owns the universe!", "I'm crying paint!", "Hall of fame: {name}!", "I can't feel my brush!", "Tell the world about {name}!", "Marry me, {name}! …kidding!", "The whole sky is yours, {name}!", "I'll never wash this brush!", "{name}, you're my hero!"],
    taste: ["Mmm, tastes like {color}?", "Blegh! Not food!", "Yum! …no. Yuck.", "Tastes purple. I think.", "Just checking the flavour!", "Mmm, crunchy!", "Don't tell anyone!", "Quality control!", "Hmm, needs salt.", "Delicious art!"],
    silly_tongue: ["Blehhh!", "Pbbbt!", "Nyeh nyeh!", "Hehehe!", "Bleh!", "Look, a tongue!"],
    silly_cross: ["Can you see me?", "Boing, boing!", "Cross-eyed art!", "Whoa, double vision!"],
    silly_dizzy: ["Whoaaa, dizzy!", "Round and round…", "The room is spinning!", "Wheee, wobbly!"],
    silly_puff: ["Puff puff!", "Hamster mode!", "Hold your breath!", "Pfffft!"],
    silly_kiss: ["Mwah!", "Kiss for you!", "Smooch!", "Mmm-mwah!", "Love you all!"],
  },

  // Seconds to paint one portrait at normal speed.
  paintSeconds: 24,

  // Before drawing, the painter studies the photo this long (0 = no thinking).
  thinkSeconds: 4,

  // Sound. Everything is generated in the browser (no files). Add ?sound=0 / ?music=0 / ?sfx=0 to the overlay address to switch parts off,
  // and press M in the overlay window to mute/unmute.
  sound: {
    music: true, sfx: true, babble: true, ambient: true, musicVolume: 0.6, sfxVolume: 1,
    // Your own sound files (put them in overlay/sfx/). Example: { pling: "rose.mp3", music: "theme.mp3", boing: { url: "hop.wav", gain: 0.8 } }.
    // Names you can set are listed in overlay/sfx/README.txt. Anything not listed keeps the generated sound.
    files: {},
  },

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

  // What the painter says most often when nobody is in line (other idle lines are mixed in).
  idleMain: "Send a \u{1F339} Rose and I'll paint you!",
  // Small sign near the top.
  legend: "\u{1F339} Rose / Heart Me = join the line · Rosa = skip 10",
  maxShown: 6,           // waiting people drawn in the line (the rest shown as +N more)

  // Gift price fixes. Keys are TikTok gift IDs (see the bridge console output) or lowercase names.
  // The overlay uses the price the bridge reports; these only override / fill gaps.
  giftCoinsById: {},
  giftCoinsByName: { "rose": 1, "heart me": 1, "rosa": 10 },
};
