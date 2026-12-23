// BotArena developer API: the bot interface contract plus JSON export and
// import of a full duel log. A bot is a JavaScript object (or module) with
//   { id, name, bid(view, rng) -> integer bid | null to pass }
// view = { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft,
//          ownScore, seatPriority, history }
// rng is a seeded mulberry32 stream: use it instead of Math.random so your
// bot stays deterministic and every duel replays from its seed.
// To add a bot: copy a reference bot in src/reference-bots.js, give it a
// unique id, and add it to REFERENCE_BOTS. It then appears in the arena
// pickers and the round-robin leaderboard automatically.

const BOT_INTERFACE_DOC = [
  '// A BotArena bot: one function, sealed bids, deterministic.',
  'const myBot = {',
  "  id: 'my-bot',            // unique, lowercase",
  "  name: 'My Bot',",
  '  bid(view, rng) {         // -> integer bid, or null to pass',
  '    // view.size          capacity units this order needs (1-5)',
  '    // view.ceiling       most points the order pays (8-28)',
  '    // view.cost          your cost: 3 * size',
  '    // view.capacityLeft  your units left this half (start 24)',
  '    // view.ordersLeft    orders left this half, incl. this one',
  '    // view.ownScore      your points so far this half',
  '    // view.seatPriority  true if you win equal bids this half',
  '    // view.history       past orders of this half, bids revealed',
  '    // rng()              seeded random in [0,1): never Math.random',
  '    if (view.capacityLeft < view.size) return null;',
  '    if (view.ceiling <= view.cost) return null; // no profit possible',
  '    return view.cost + 2;  // valid: above cost, at/below ceiling',
  '  },',
  '};',
  '// Register it: add myBot to REFERENCE_BOTS in src/reference-bots.js.',
].join('\n');

/** Export a full duel log as pretty JSON (seed, bots, orders, every bid). */
function exportDuelLogJSON(duel) {
  return JSON.stringify({
    format: 'botarena-duel-log/v1',
    seed: duel.seed,
    botA: duel.botA,
    botB: duel.botB,
    logHash: duel.logHash,
    scoreA: duel.scoreA,
    scoreB: duel.scoreB,
    winner: duel.winner,
    rules: '30 orders x2 halves seats swapped, start capacity 24, cost 3/unit, lowest valid bid wins, Seat 1 tie priority',
    orders: duel.orders,
    log: duel.log,
  }, null, 2);
}

/**
 * Import a duel log JSON: validates the format, then re-runs the duel from
 * its seed and bot ids and checks the log hash matches, proving the import
 * is the same deterministic duel. Returns { duel, hashMatches }.
 */
function importDuelLogJSON(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error('Not valid JSON: ' + err.message);
  }
  if (!data || data.format !== 'botarena-duel-log/v1') {
    throw new Error('Missing format "botarena-duel-log/v1".');
  }
  if (!Number.isInteger(data.seed) || typeof data.botA !== 'string' || typeof data.botB !== 'string') {
    throw new Error('Log needs an integer seed and botA / botB ids.');
  }
  const known = (id) => ALL_BOTS.some((b) => b.id === id);
  if (!known(data.botA) || !known(data.botB)) {
    throw new Error('Unknown bot id in log (this build ships: ' +
      ALL_BOTS.map((b) => b.id).join(', ') + ').');
  }
  const duel = runDuel(botById(data.botA), botById(data.botB), data.seed);
  return { duel, hashMatches: duel.logHash === data.logHash, importedHash: data.logHash };
}

/** Download helper for the export button (Blob, no network). */
function downloadDuelLog(duel) {
  const blob = new Blob([exportDuelLogJSON(duel)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'botarena-duel-seed-' + duel.seed + '-' + duel.logHash + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
