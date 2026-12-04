# PaintTheTiktok

A TikTok LIVE overlay.

A cartoon painter stands at an easel and paints viewers' profile pictures: line art, then shading, then colour.
Viewers line up on the left by sending gifts. Finished paintings are ripped off the easel and swing in the sky.

## Just for you (fastest)

1. Install Node.js once from nodejs.org (the LTS version, 22 or newer, click Next until done).
2. Double-click **start** (Windows; it is `start.bat`, Windows hides the `.bat`) or **start.command** (Mac).
   The first time it installs what it needs and asks for your TikTok username (saved in `username.txt`).
3. Your browser opens the page with your link. Add that link to your LIVE (below). Keep the black window open while you are LIVE.

Next time it is just step 2. Go LIVE before or after starting it: it connects by itself when your LIVE starts.
Do not open the .html files by double-clicking them: they only work through the painter's own window (start.bat / start.command), and the page will say so if you do.
You need a free Euler Stream key (eulerstream.com): the launcher asks for it the first time and saves it (in `apikey.txt`). The free (Community) plan can't sign TikTok requests directly (that needs the paid Business plan), so when Euler says "requires a Business plan" the overlay automatically switches to Euler's free cloud connection (a WebSocket) and keeps checking every 30 seconds until your LIVE starts. Check speed can be changed with `CLOUD_CHECK_SECONDS`. If gifts, likes or follows don't show up in cloud mode, copy the `first "..." message from the cloud` lines from the window and send them over. To change the username, delete `username.txt`.

## Other ways to use it

### A. Put it online at your own web address (see DEPLOY.md)

Put this folder on any host that runs Node or Docker. Then **every streamer just opens your website, types their
TikTok name, and copies their link**. No downloads, no accounts.

The project includes a `Dockerfile` and a `render.yaml` (works on Render, Railway, Fly.io, a VPS...).
Example with Render: put the folder in a GitHub repo, then New > Blueprint > pick the repo. The settings are:

| Setting | Meaning |
|---|---|
| `PUBLIC=1` | Public mode (the Dockerfile sets it). Fake gifts are blocked on real overlays; listens on all addresses. |
| `EULER_API_KEY` | **Needed.** The connector gets TikTok's request signed by Euler Stream. Create a free key at eulerstream.com. (On your own computer you can put it in `apikey.txt` instead.) |
| `MAX_ROOMS` | How many TikTok accounts the server follows at once (default 30). |
| `IDLE_MINUTES` | A room closes this long after the last overlay stops watching (default 10). |
| `LIVE_CHECK_SECONDS` | How often it checks whether an account is LIVE yet (default 1). |
| `RETRY_SECONDS` | How often it retries after a real error such as a signing problem (default 20, slower if errors repeat). |

How it works: each username is a **room**. Opening `/overlay/?u=name` (or the website) creates the room, connects to
that account's LIVE, retries by itself until the account goes LIVE, and closes the room when nobody is watching.
Each room has its own line, so streamers never see each other's viewers. The website's fake-viewer preview uses a
private `demo-...` room.

Free hosts sleep when idle and drop connections when they restart. The overlay reconnects by itself, but the line
and the current painting reset. For real use pick a host that stays awake.

### B. Run it by hand

You need Node 22 or newer (nodejs.org, the LTS version).

```
npm install
node bridge.js            # then open http://localhost:3000
```

Type your username on the page, copy your link, add it to your stream. `node bridge.js yourname` opens straight
away, `node bridge.js --mock` starts with fake viewers. Another port: `PORT=4000 node bridge.js`.
In this local mode the "Try gifts" box also works on your real overlay.

### Mobile or Windows
The website has a **Mobile / Windows** switch at the top. Windows makes a link ending in `&mode=windows` that fills a wide 16:9 screen (LIVE Studio or OBS at 1920 x 1080) with matching sky and ground at the sides. Mobile gives the plain portrait link. TikTok's phone app has no place to add a web overlay link, as far as I know, so streaming with the painter needs a PC.

### What he says and how he moves
He says things at random from about 270 lines in `lines` in `overlay/config.js`: idle chatter, hello to the person being painted, thinking, painting comments, brush dips, done, follow thanks, rain, tearing the paper off, and separate thank-you lines for expensive gifts (10+, 100+, 1,000+ and 10,000+ coins; they also trigger a silly celebration). Edit, add or remove lines freely; `{name}` is the viewer, `{gift}` the gift and `{color}` the paint colour. He does not repeat a line until he has used them all, and every third idle line is the Rose call.
His mouth opens and closes with each syllable, his head nods, eyebrows pop, the palette hand gestures, he blinks, breathes and looks around, thinks with his brush hand on his chin and a tilted head, sometimes sits on a stool to paint (`sit.chance` in the config), has different faces (focused while painting, proud when done, happy), and jumps (with a boing) for gifts, follows, Color Rain and finished paintings. From time to time he pulls a silly face: tongue out with a wink, cross-eyed, dizzy, puffed cheeks, or a blown kiss, each with its own sound. Sometimes he tastes the paint after dipping the brush.

### Sound
Music, effects and the painter's "tu-tu-tu" voice are generated in the browser (no audio files). Opened from the website's **Open overlay window** button, from `start.bat` / `start.command` (they open a clean overlay window with sound allowed), or as an OBS browser source, the sound starts by itself. The preview on the website is silent by default so you never hear two painters at once; click "Preview is silent" under it to hear it. If you paste the link straight into a browser tab, the browser blocks sound until a click, so the overlay shows a small "Click here once to turn the sound on" button. Press **M** to mute. Add `&sound=0` to the link to turn everything off, or `&music=0`, `&sfx=0`. Volumes and on/off are in `sound` in `overlay/config.js`. To use your own sound files instead of the generated ones, put them in `overlay/sfx/` and list them under `sound.files` (names are in `overlay/sfx/README.txt`). For viewers to hear it, the audio of that window/tab has to be captured by whatever shares it (sharing a Chrome tab with "share tab audio", or OBS capturing browser audio); I could not test how TikTok LIVE Studio's Link source handles audio.

### Putting the link on your stream
Your link looks like `https://your-site/overlay/?u=yourname` (add `&test=1` for a test panel).
- **TikTok LIVE Studio:** Sources `+` > Link > paste the link.
- **OBS:** Browser source, paste the link, size 1080 x 1920 (portrait). The page scales itself.
- **Screen share:** open the link in its own window and capture that window.

### What was and was not tested
Tested in a browser and by script: the website, the overlay, every rule (`node test-queue.cjs`, 19 tests), and the
server (`node test-server.mjs`, 11 tests: rooms, isolation, limits, idle cleanup, origin checks).
**Not tested:** a real TikTok connection and TikTok LIVE Studio's Link source. The connector library could not be
installed in my sandbox, so the code that reads avatars and names from real events is written for several known
layouts but never ran against a real stream. If avatars or names are missing, see "If avatars or names do not show".

### Limits you cannot remove
- The connector is **unofficial** and can break when TikTok changes things. TikTok does not endorse it.
- TikTok's own rules for going LIVE (for example a minimum follower count and age 18+) are TikTok's, not this tool's.

## The rules (all editable in `overlay/config.js`)

The person being painted has a special spot at the bottom of the line (gold ring, palette badge). The numbered line starts at #1 = next up.

| Gift | Coins | What happens |
|---|---|---|
| Rose, Heart Me, TikTok (anything worth 1 coin) | 1 | Joins the line. If already in line (or being painted): does nothing, and the overlay says so. |
| Finger Heart | 5 | Skips 5 places |
| Rosa | 10 | Skips 10 places (joins at the back first if not in line) |
| Doughnut | 30 | Skips 30 places |
| Hand Hearts, Confetti | 100 | Jumps to the front of the line (#1, next up) |
| Sunglasses, Corgi, Money Gun | 199+ | Front of the line, and COLOR RAIN: painter paints 2.5x faster for 15 s |
| Galaxy (and Lion, Rocket...) | 1,000+ | As above, rain lasts 30 s, golden frame, painting hangs 45 s and returns more often |
| Universe | 30,000+ | As above, night sky and stars, rain lasts 60 s, painting hangs 120 s |

A skip never passes the person being painted, so #10 + Rosa = #1. Skips never get ahead of someone who already jumped to the front with an equal or bigger gift
(a Galaxy cannot cut in front of a Universe), and a combo of gifts adds up (3 Rosas = skip 30).
If the person being painted sends a Rosa or bigger, they queue up for a second portrait.

- **Thinking:** before the first stroke the painter studies the photo for `thinkSeconds` (default 4, set 0 to skip), with a scan line over the picture and three thought lines (`thinkLines`).
- **Arm length:** `ARM_LEN` in `overlay/index.html` (195).
- **Nobody in line:** the painter says "Send a Rose and I'll paint you!"
- **Likes:** fill the rainbow bar at the top (50 likes by default, with a counter like "23 / 50 likes" on the bar). When it is full, COLOR RAIN.
- **Follows:** painter waves and says thank you. Set `follow.joinsLine: true` to also put new followers in line.
- **Long line:** only `maxShown` waiting people are drawn (default 6). The rest show as "+N more".

## Prices

TikTok gift names change by region, and price lists on the web disagree. The bridge loads the gift list from TikTok
and prints it on start, for example `Rose = 1, Rosa = 10 (expect 1 and 10)`. If those numbers look wrong, or a gift
is mis-priced, fix it in `giftCoinsById` (by gift ID, which the bridge prints for every gift it sees).

## If avatars or names do not show

TikTok's event fields differ between library versions. Start the server with `DUMP=1 node bridge.js yourname` and
it prints the first raw gift, like and follow event (in a hosted setup add `DUMP=1` as an environment variable). Check where the profile picture URL lives and adjust `avatarOf`
in `bridge.js`. This part is written to handle several known layouts but has not been run against a live stream.

## Files

- `site/index.html` the website (type a name, get a link, preview)
- `overlay/index.html` the overlay (painter, easel, painting effect, line, sky papers)
- `overlay/config.js` every setting
- `overlay/sound.js` music, effects and voice (Web Audio)
- `overlay/queue.js` the line rules (tested: `node test-queue.cjs`)
- `bridge.js` the server: one room per TikTok username, serves the site and overlay, proxies avatars
- `start.bat`, `start.command` double-click launchers (Windows, Mac)
- `Dockerfile`, `.dockerignore`, `render.yaml` hosting files
- `test-server.mjs` 11 tests of the server
- `test-queue.cjs` 19 tests of the rules

## Notes

- The unofficial connector can break when TikTok changes things, and using it is not something TikTok endorses. Check TikTok's terms yourself.
- The painter is an original character. Keep it that way rather than copying another creator's.
- Finished paintings are remembered in the browser (last 40) so old ones can reappear in the sky between streams.
