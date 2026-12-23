# BotArena — replayable sealed-bid duels for autonomous bots

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ibrahimdiaz0x/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ibrahimdiaz0x/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over delivery orders in a complete browser
app: watch a live duel, replay a loss move by move from its seed, check the
round-robin leaderboard, and compare two versions of your own bot on identical
tasks. Everything is deterministic — the same seed and the same two bots always
produce exactly the same duel log, and the app shows the seed plus a short hash
of the log so you can prove it.

## How to open

No build step, no network, no dependencies.

- Serve the folder and open the app in desktop Chrome:

  ```sh
  node serve.ts        # then open http://localhost:8080
  ```

  Any static file server pointed at `game/` works the same way.
- Or open `game/index.html` directly in Chrome — the app is plain HTML/CSS/JS
  (`game/index.html` + classic scripts in `game/src/`).

Deep links work through the URL hash, e.g.
`#screen=replay&botA=taktik&botB=sprint&seed=4217&step=37` opens that exact
replay state.

## The duel rules

- A duel is **30 delivery orders**; each needs **1–5 capacity units** and pays
  at most **8–28 points** (its price ceiling).
- Each bot starts each half with **24 capacity units**. Cost is **3 points per
  unit**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and submit one hidden integer bid, or pass.
- A bid is valid only **above cost**, **at or below the ceiling**, and with
  **enough capacity left**. An order with no valid bid goes to nobody.
- The **lowest valid bid wins**; equal bids go to **Seat 1** (fixed seat
  priority, shown on screen). The winner spends the capacity and earns
  **bid − cost**.
- The same 30 orders are played **twice with the seats swapped**, each bot
  restarting at 24 units. The higher total score wins; equal totals draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play / pause / step forward and
   back order by order with both bids, the winner, capacity left and running
   score visible.
2. **Replay** — open any finished duel from its seed (seed and log hash in
   large type) and step through every order with an explanation of why it was
   won or lost.
3. **Leaderboard** — round-robin of all built-in bots (every pair, 16 seeds,
   seats swapped each duel) with W/D/L, league points (3 per win, 1 per draw)
   and average score, plus head-to-head results.
4. **Version compare** — run bot version X and version Y against the same
   three opponents on the same seeds; see the score/points difference and the
   list of orders where the result changed, biggest swings first.
5. **Developer** — the bot interface contract, plus JSON export and import of
   a full duel log (import re-runs the duel from its seed and verifies the log
   hash).

## Built-in bots

All deterministic, shipped in `game/src/reference-bots.js`:

- **Sprint** — bids low to win volume.
- **Marge** — bids near the ceiling for margin, passes on thin orders.
- **Taktik** — adapts its margin to remaining capacity and orders left.
- **Sparfuchs** — hoards its units for orders with a rich margin per unit.
- **Zufall-fix** — seeded pseudo-random bids (replays exactly from the seed).

Versioned variants (Taktik v1/v2, Sprint v1/v2, Marge v1/v2) feed the version
comparison screen.

## Bot interface

A bot is a JavaScript object (or module) with one function:

```js
const myBot = {
  id: 'my-bot',            // unique, lowercase
  name: 'My Bot',
  bid(view, rng) {         // -> integer bid, or null to pass
    // view.size          capacity units this order needs (1-5)
    // view.ceiling       most points the order pays (8-28)
    // view.cost          your cost: 3 * size
    // view.capacityLeft  your units left this half (start 24)
    // view.ordersLeft    orders left this half, incl. this one
    // view.ownScore      your points so far this half
    // view.seatPriority  true if you win equal bids this half
    // view.history       past orders of this half, bids revealed
    // rng()              seeded random in [0,1): never Math.random
    if (view.capacityLeft < view.size) return null;
    if (view.ceiling <= view.cost) return null; // no profit possible
    return view.cost + 2;  // valid: above cost, at/below ceiling
  },
};
```

## How to add a bot

1. Copy a strategy in `game/src/reference-bots.js` and give it a unique `id`,
   a `name`, a `color` and a `tagline`.
2. Add it to the `REFERENCE_BOTS` array. It then appears in the arena and
   replay pickers and in the round-robin leaderboard automatically.
3. Use the seeded `rng` argument for any randomness — never `Math.random` —
   or your duels will stop replaying from their seed.
4. To compare two versions of it, add both to `BOT_VERSIONS` in the same file.

## Duel log JSON

The Developer screen exports the current duel as `botarena-duel-log/v1` JSON:
seed, bot ids, log hash, scores, the 30 orders and the full 60-order log with
every bid, verdict, winner, profit, capacity and running score. Importing a
log re-runs the duel from its seed and checks that the hash matches.

## Repository layout

- `game/` — the app (`index.html` + `src/duel-engine.js`,
  `src/reference-bots.js`, `src/leaderboard-and-compare.js`,
  `src/developer-api.js`, `src/arena-ui.js`). Opens as-is, offline.
- `main.ts` — Node 22 entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library
  (`vendor/makefun-game.ts`), unchanged.
- `screenshots/` — four real 1280×480 captures of the running app.
- `serve.ts` — tiny static server for local play (`node serve.ts`).
- `shots.json` — the deep links each screenshot was captured from.

## License

MIT — see [LICENSE](LICENSE).
