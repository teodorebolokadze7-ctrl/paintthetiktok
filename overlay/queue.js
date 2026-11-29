/* Queue + gift rules for the painter overlay.
   Works in the browser (window.PainterQueue) and in Node (require / import).

   Rules (all numbers come from config.line):
   - A gift worth <= joinMaxCoins (Rose, Heart Me, ...) joins the line.
     If the viewer is already in line it does NOTHING (the overlay says so).
   - A gift worth more than joinMaxCoins skips ahead coinsPerPlace places per coin
     (times the combo count). If the viewer is not in line yet they join at the
     back first, then skip. A gift worth >= goNextAtCoins goes straight to the front.
   - A gift worth >= rain.atCoins also asks for COLOR RAIN (painter paints faster).
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PainterQueue = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function createQueue(lineCfg, rainCfg) {
    const cfg = Object.assign({ joinMaxCoins: 1, coinsPerPlace: 1, goNextAtCoins: 100 }, lineCfg || {});
    const rainAt = (rainCfg && rainCfg.atCoins) || Infinity;
    const line = []; // people waiting (not the one currently being painted)
    let cur = null;  // the person being painted right now (counts as #1 in the line)

    const find = (id) => line.findIndex((e) => e.userId === id);

    function handleGift(g) {
      const coins = Number(g.coins) || 0;
      const count = Math.max(1, Number(g.count) || 1);
      const out = { events: [], rain: false };
      if (coins <= 0 || !g.userId) return out;

      const who = { userId: g.userId, nickname: g.nickname || 'viewer', avatarUrl: g.avatarUrl || '' };
      let pos = find(who.userId);
      const wasInLine = pos >= 0;
      const isCur = !wasInLine && !!cur && cur.userId === who.userId;
      if (wasInLine) { line[pos].nickname = who.nickname; if (who.avatarUrl) line[pos].avatarUrl = who.avatarUrl; }

      if (coins >= rainAt) out.rain = true;

      // 1-coin tier: Rose, Heart Me, ...
      if (coins <= cfg.joinMaxCoins) {
        if (wasInLine) {
          out.events.push({ type: 'ignored', user: who, position: pos + 1 });
        } else if (isCur) {
          out.events.push({ type: 'ignored', user: who, position: 0, current: true }); // being painted = already #1
        } else {
          line.push(who);
          out.events.push({ type: 'joined', user: who, position: line.length });
        }
        return out;
      }

      // skip tier
      let joined = false;
      if (!wasInLine) { line.push(who); pos = line.length - 1; joined = true; }
      // "Go next" gifts jump to the front, but never ahead of someone who already jumped with an equal or
      // bigger gift (so a Galaxy cannot cut in front of a Universe). Plain skips cannot pass those people either.
      const toFront = coins >= cfg.goNextAtCoins;
      let vip = 0; while (vip < line.length && line[vip].front) vip++;
      let to;
      if (toFront) { to = 0; while (to < pos && (line[to].front || 0) >= coins) to++; }
      else {
        const floor = line[pos].front ? 0 : Math.min(vip, pos);
        to = Math.max(floor, pos - Math.floor(coins * cfg.coinsPerPlace * count));
      }
      if (to !== pos) {
        const [e] = line.splice(pos, 1);
        line.splice(to, 0, e);
      }
      if (toFront) line[to].front = Math.max(line[to].front || 0, coins);
      out.events.push({
        type: 'moved', user: who, joined, from: pos + 1, to: to + 1,
        places: pos - to, toFront: toFront && to === 0, position: to + 1,
      });
      return out;
    }

    // Free join (used when a follow is allowed to put someone in line).
    function join(g) {
      const out = { events: [], rain: false };
      if (!g.userId) return out;
      const who = { userId: g.userId, nickname: g.nickname || 'viewer', avatarUrl: g.avatarUrl || '' };
      const pos = find(who.userId);
      if (pos >= 0) out.events.push({ type: 'ignored', user: who, position: pos + 1 });
      else if (cur && cur.userId === who.userId) out.events.push({ type: 'ignored', user: who, position: 0, current: true });
      else { line.push(who); out.events.push({ type: 'joined', user: who, position: line.length }); }
      return out;
    }

    return {
      handleGift,
      join,
      next: () => { cur = line.shift() || null; return cur; },
      done: () => { cur = null; },
      current: () => cur,
      peek: () => line[0],
      size: () => line.length,
      list: () => line.slice(),
      clear: () => { line.length = 0; cur = null; },
    };
  }
  return { createQueue };
});
