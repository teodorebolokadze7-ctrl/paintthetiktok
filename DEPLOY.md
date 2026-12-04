# Get your own web address: PaintTheTiktok

Goal: `https://paintthetiktok.onrender.com` (or a name close to it). You do this once, about 10 minutes,
and nothing runs on your computer afterwards. It needs two free accounts: GitHub and Render.

## 1. Put the folder on GitHub
1. Make a free account at github.com and press **New repository**. Name it `paintthetiktok`. Keep it Private if you like.
2. Press **uploading an existing file**, unzip this project on your computer, and drag **everything inside the
   `painter-overlay` folder** into the page (the files themselves, not the folder). Press **Commit changes**.

## 2. Put it online with Render
1. Make a free account at render.com and sign in with GitHub.
2. Press **New +** > **Blueprint**, pick your `paintthetiktok` repository, press **Apply**.
   (The file `render.yaml` already holds the settings and the name.)
3. Wait for the build to say **Live**. Your address is shown at the top: `https://paintthetiktok.onrender.com`.
   If the name `paintthetiktok` is taken, Render adds letters. Rename it in Settings, or buy a domain
   (for example paintthetiktok.com) and attach it under Settings > Custom Domains.
4. **Required in practice:** in Render open your service > Environment > add `EULER_API_KEY` with a key from
   eulerstream.com (sign up free, create an API key). The connector cannot talk to TikTok without TikTok's request
   being signed by that service. Without a key you get "Failed to sign a request" and it never connects.
   A free (Community) key works too: Euler's signing needs the paid Business plan, so the overlay then switches
   by itself to Euler's free cloud connection and checks every 30 seconds until your LIVE starts.
   Save, and Render restarts it.

## 3. Use it
Open your address, type your TikTok name, copy the link `https://paintthetiktok.onrender.com/overlay/?u=yourname`
and paste it in LIVE Studio (Sources + > Link) or an OBS Browser source (1080 x 1920).

## Keep it always on
Free Render services go to sleep after about 15 minutes with no visitors, and a sleeping server cannot hear your LIVE.
Pick one:
- **Free:** make a free account at uptimerobot.com and add an HTTP monitor for `https://YOUR-ADDRESS/healthz`
  checking every 5 minutes. The pings keep it awake.
- **Paid:** Render's paid plan (about $7 a month) never sleeps. Railway and Fly.io also work with the same Dockerfile.

## Know before you rely on it
- A restart resets the line and the current painting.
- Not tested from here: a real TikTok connection from a cloud server. Some TikTok connections from data-center
  addresses can be refused. If your page says it cannot connect while you are LIVE, tell me what it says.
- Paid hosts (a few dollars a month) do not sleep.
