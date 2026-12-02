#!/bin/bash
# Mac / Linux: double-click (Mac) or run ./start.command
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. One-time install: download the LTS version from nodejs.org, then run this again."
  (open https://nodejs.org || xdg-open https://nodejs.org) >/dev/null 2>&1
  read -n 1 -s -r -p "Press any key..."; exit 1
fi
if [ ! -d node_modules ]; then echo "First run: installing, this takes a minute..."; npm install --omit=dev || { echo "Install failed. Check your internet connection and run this again."; read -n 1 -s -r -p "Press any key..."; exit 1; }; fi
if [ ! -s username.txt ]; then read -r -p "Your TikTok username, then Enter: " U; echo "$U" > username.txt; fi
if [ ! -s apikey.txt ] && [ -z "$EULER_API_KEY" ]; then
  echo; echo "TikTok needs a free key to connect. Get one at eulerstream.com (sign up, create an API key)."
  read -r -p "Paste your key and press Enter (or just Enter to skip): " K; [ -n "$K" ] && echo "$K" > apikey.txt
fi
NAME=$(tr -d '@ \r\n' < username.txt)
echo "Starting for @$NAME ... keep this window open while you are LIVE."
node bridge.js "$NAME" --open --window
echo; echo "The painter stopped. Read the message above."; read -n 1 -s -r -p "Press any key..."
